# Código-fonte completo do VortexCut

Esta pasta contém uma cópia do código-fonte do editor: Electron, renderer, efeitos,
assets necessários, configurações, scripts, testes e manifestos do npm. Os arquivos
foram copiados do projeto; não são apenas exemplos ou o conteúdo compilado do
executável.

## Executar e compilar no Windows

Instale Node.js 20 ou superior. A partir da pasta raiz do repositório, execute:

```powershell
cd GITHUB\codigos
npm ci
npm run check
npm test
npm start
```

`npm ci` baixa as dependências listadas em `package-lock.json`. Para gerar o
executável portátil:

```bat
build.bat
```

O build gera a pasta `dist` localmente. Ela e `node_modules` não estão incluídas nesta
cópia; `npm ci` recria as dependências e `build.bat` gera o executável.

## Conteúdo da cópia

- `electron/`, `renderer/` e `effects/` — implementação do editor e efeitos.
- `assets/` e `config/` — recursos locais e configurações padrão.
- `scripts/`, `tests/`, `package.json` e `package-lock.json` — validação, testes,
  dependências e comandos.
- `README_EDITOR.md` — documentação do produto copiada do projeto.
- `docs/EFFECT_API.md` — contrato para criar efeitos, transições e texto.
- `exemplos/` — exemplos extras copiáveis e gerador de mídia, não necessários para
  executar o editor.

Cache, `node_modules`, builds anteriores e mídia de teste gerada não são incluídos.

## Ambiente virtual Python (opcional)

O editor é um aplicativo JavaScript/Electron e não precisa de `venv`. O ambiente
Python serve apenas para executar o gerador de demonstração dentro de `exemplos/`:

```powershell
cd GITHUB\codigos\exemplos
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe gerar_videos_demo.py
```

Veja [`exemplos/README.md`](exemplos/README.md) para detalhes e para copiar os módulos
JavaScript para a pasta de efeitos do usuário.
