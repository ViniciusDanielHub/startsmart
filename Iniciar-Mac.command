#!/bin/bash
# Start Smart: dois cliques para instalar tudo e abrir o site (Mac).
cd "$(dirname "$0")" || exit 1

V=$'\033[38;5;203m'; R=$'\033[38;5;141m'; G=$'\033[38;5;114m'; Y=$'\033[38;5;221m'; B=$'\033[1m'; N=$'\033[0m'
clear
printf "\n  %sStart%s %sSmart%s  · preparando tudo para você\n" "$V$B" "$N" "$R$B" "$N"

falha() {
  printf "\n  %s✗%s %s\n" "$V" "$N" "$1"
  printf "    Confira sua internet e tente de novo. Se continuar, mande um print desta janela.\n\n"
  read -r -p "  Pressione Enter para fechar..." _
  exit 1
}

baixar_node() {
  case "$(uname -m)" in arm64) arq=arm64 ;; x86_64) arq=x64 ;; *) falha "Este Mac não é compatível." ;; esac
  base="https://nodejs.org/dist/latest-v22.x"
  tmp="$(mktemp -d)"
  printf "\n  %s!%s Primeira vez: vou baixar o Node.js (uns 40 MB). Não precisa de senha.\n\n" "$Y" "$N"
  curl -fsSL "$base/SHASUMS256.txt" -o "$tmp/sums" || falha "Não consegui falar com o site do Node.js."
  linha="$(grep -E "node-v[0-9.]+-darwin-$arq\.tar\.gz\$" "$tmp/sums" | head -1)"
  [ -n "$linha" ] || falha "Não encontrei a versão do Node.js para o seu Mac."
  nome="${linha##* }"
  curl -fL --progress-bar "$base/$nome" -o "$tmp/$nome" || falha "O download do Node.js falhou."
  (cd "$tmp" && printf '%s\n' "$linha" | shasum -a 256 -c - >/dev/null 2>&1) || falha "O arquivo baixado veio corrompido."
  rm -rf .node && mkdir -p .node
  tar -xzf "$tmp/$nome" -C .node --strip-components=1 || falha "Não consegui abrir o arquivo do Node.js."
  rm -rf "$tmp"
  printf "  %s✓%s Node.js pronto\n" "$G" "$N"
}

NODE=""
if command -v node >/dev/null 2>&1 && node scripts/node-ok.js >/dev/null 2>&1; then
  NODE="$(command -v node)"
elif [ -x .node/bin/node ] && .node/bin/node scripts/node-ok.js >/dev/null 2>&1; then
  NODE="$PWD/.node/bin/node"
else
  baixar_node
  NODE="$PWD/.node/bin/node"
fi
export PATH="$(dirname "$NODE"):$PATH"

"$NODE" iniciar.js "$@"
codigo=$?
printf "\n"
if [ $codigo -ne 0 ]; then
  read -r -p "  Algo deu errado. Pressione Enter para fechar..." _
else
  printf "  Start Smart desligado. Pode fechar esta janela.\n\n"
fi
