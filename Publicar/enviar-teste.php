<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

function reply(int $status, array $result): void {
    http_response_code($status);
    echo json_encode($result, JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    reply(405, ['ok' => false]);
}
if (!preg_match('~^application/json(?:\s*;|$)~i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    reply(415, ['ok' => false]);
}
$payload = json_decode(file_get_contents('php://input', false, null, 0, 12000) ?: '', true);
if (!is_array($payload)) {
    reply(400, ['ok' => false]);
}

if (!is_string($payload['name'] ?? null) || !is_string($payload['email'] ?? null)
    || !is_string($payload['phone'] ?? null) || !is_string($payload['path'] ?? null)) {
    reply(422, ['ok' => false]);
}
$name = trim($payload['name']);
$email = trim($payload['email']);
$phone = trim($payload['phone']);
$path = $payload['path'];
$digits = preg_replace('/\D/', '', $phone);
$areas = [
    'ingles-basico' => 'Inglês Básico',
    'ingles-intermediario' => 'Inglês Intermediário',
    'ingles-avancado' => 'Inglês Avançado',
];
if (!preg_match('/^[^\p{C}]{2,100}$/u', $name)
    || strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)
    || !preg_match('/^[+0-9 ()-]{8,28}$/D', $phone)
    || strlen($digits) < 8 || strlen($digits) > 15 || !isset($areas[$path])) {
    reply(422, ['ok' => false]);
}

$questions = require __DIR__ . '/teste-questoes.php';
$answers = $payload['answers'] ?? null;
if (!is_array($answers) || array_keys($answers) !== range(0, count($questions) - 1)) {
    reply(422, ['ok' => false]);
}
$groups = [0, 0, 0];
$details = [];
foreach ($questions as $i => [$question, $options, $key]) {
    $answer = $answers[$i];
    if (!is_int($answer) || !isset($options[$answer])) {
        reply(422, ['ok' => false]);
    }
    if ($answer === $key) {
        $groups[intdiv($i, 6)]++;
    }
    $details[] = sprintf('%d. %s%sResposta: %s%sGabarito: %s',
        $i + 1, $question, PHP_EOL, $options[$answer], PHP_EOL, $options[$key]);
}
$score = array_sum($groups);
$level = $groups[0] < 4 ? 'Básico' :
    ($groups[1] >= 4 && $groups[2] >= 4 ? 'Avançado' : 'Intermediário');
if ($groups[1] < 3 && $groups[2] < 3) {
    $level = 'Básico';
}

$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$limitPath = sys_get_temp_dir() . '/start-smart-assessment-' . hash('sha256', __DIR__ . '|' . $ip);
$lock = @fopen($limitPath, 'c+');
if ($lock === false) {
    reply(503, ['ok' => false]);
}
if (!flock($lock, LOCK_EX)) {
    fclose($lock);
    reply(503, ['ok' => false]);
}
$now = time();
$recent = array_values(array_filter(
    explode(',', stream_get_contents($lock) ?: ''),
    static function (string $value) use ($now): bool { return ctype_digit($value) && (int) $value > $now - 900; }
));
if (count($recent) >= 5) {
    fclose($lock);
    reply(429, ['ok' => false]);
}

$body = implode(PHP_EOL, [
    'Start Smart | Teste de nivelamento', '',
    'Nome: ' . $name, 'E-mail: ' . $email, 'Telefone: ' . $phone,
    'Página de origem: ' . $areas[$path], '',
    'Pontuação: ' . $score . '/' . count($questions),
    'Bloco básico: ' . $groups[0] . '/6',
    'Bloco intermediário: ' . $groups[1] . '/6',
    'Bloco avançado: ' . $groups[2] . '/6',
    'Nível sugerido: ' . $level,
    '', 'Respostas', '', implode(PHP_EOL . PHP_EOL, $details),
]);
$recipient = 'adm.start.smart@usa.com';
$sender = getenv('START_SMART_MAIL_FROM') ?: '';
$headers = [
    'MIME-Version' => '1.0',
    'Content-Type' => 'text/plain; charset=UTF-8',
    'Content-Transfer-Encoding' => 'base64',
    'Reply-To' => $email,
];
if (filter_var($sender, FILTER_VALIDATE_EMAIL)) {
    $headers['From'] = $sender;
}
$sent = @mail($recipient, 'Start Smart - Resultado do teste de ingles', chunk_split(base64_encode($body)), $headers);
if ($sent) {
    $recent[] = (string) $now;
    ftruncate($lock, 0);
    rewind($lock);
    fwrite($lock, implode(',', $recent));
}
fclose($lock);
reply($sent ? 200 : 503, ['ok' => $sent, 'score' => $score]);
