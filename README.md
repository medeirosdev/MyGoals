# MyGoals

Planejador visual de metas de vida. Você planeja **de trás para frente**: começa pelo destino (a visão, à esquerda do mapa) e vai desdobrando o que precisa até chegar nas ações de hoje (à direita). As trajetórias podem ser lineares ou não lineares, com bifurcações, caminhos alternativos e pré-requisitos.

Desktop para **Linux e Windows** (Tauri 2 + React + React Flow). Os dados ficam só no seu computador.

## Como usar

- **Primeira vez:** responda as 3 perguntas (Onde quero chegar? O que gostaria de fazer da vida? Com o que gostaria de trabalhar?) e o primeiro esboço do mapa é criado.
- **Criar itens:** use a paleta embaixo, dê um duplo clique no fundo ou use os atalhos.
- **Quebrar uma meta:** selecione o item e aperte **Tab**. Isso cria, à direita, uma parte menor já ligada a ele (Visão → Meta grande → média → pequena → Ação).
- **Ligar itens:** toda seta se lê como **"precisa de"**. Arraste da bolinha à direita de um item até o item de que ele precisa. Clique na ligação para mudar o tipo:
  - *Precisa de*: o progresso das partes sobe automaticamente até a visão.
  - *Precisa antes*: o item mostra "Aguardando" até o outro ser concluído.
  - *Alternativa a*: plano B, com linha pontilhada.
- **Decisões:** use um nó *Decisão* com várias ligações saindo dele, e escreva a condição de cada caminho no rótulo da ligação.
- **Mapas:** crie vários na barra lateral, por exemplo três versões alternativas da sua vida.
- **Áreas da vida:** clique numa área na barra lateral para destacá-la no mapa.
- **Tags:** até 3 por card, cada uma com uma cor (ex.: "Precisa de Pós", "Urgente"). Crie digitando no campo **Tags** dos detalhes; as tags ficam numa biblioteca compartilhada entre todos os mapas. Clique numa tag do card para renomear, trocar a cor ou excluir (vale para todos os cards). Na barra lateral, clique numa tag para destacar no mapa os cards que a têm.

### Atalhos

| Tecla | Ação |
|---|---|
| `V` `1` `2` `3` `K` `A` `H` `D` | Visão, Meta grande/média/pequena, Marco, Ação, Hábito, Decisão |
| `Tab` | Quebrar o item selecionado em partes |
| `L` | Organizar automaticamente |
| `F` | Enquadrar tudo |
| `Delete` | Excluir seleção |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Desfazer / refazer |
| `Ctrl+J` | Abrir/fechar o assistente |

## Assistente de IA (opcional, via CLI)

A IA só age quando você pede, e nada entra no mapa sem você aceitar. Ela usa o CLI que já está instalado e logado na sua máquina, sem chave de API:

- **Claude CLI** (`claude`)
- **Antigravity** (`agy`)

Escolha qual usar no canto inferior esquerdo. São três modos:

| Modo | O que faz |
|---|---|
| **Planejamento** | Quebra metas em metas médias, pequenas, marcos e ações, já conectados. Você aceita uma por uma ou todas. |
| **Reflexão** | Pergunta "por quê?" várias vezes (5 porquês) e, no fim, sugere o texto do campo "Por que isso importa?". |
| **Crítica** | Revisão honesta: metas vagas, prazos irreais, lacunas, conflitos entre áreas, falta de plano B. |

Como funciona por baixo: o backend Rust executa o CLI em modo não interativo (`claude -p` com o prompt pelo stdin, ou `agy --print=…`), numa pasta temporária vazia, pedindo JSON validado por um JSON Schema (`--json-schema`). No Claude, as ferramentas ficam desligadas (`--tools ""`), então ele só responde texto. Veja `app/src-tauri/src/ai.rs` e `app/src/ai.ts`.

## Desenvolvimento

Requisitos: Node 20+, Rust e as [dependências do Tauri](https://tauri.app/start/prerequisites/) (no Linux: `webkit2gtk-4.1`).

```bash
cd app
npm install
npm run tauri dev      # app com recarga automática
npm run dev            # só a interface no navegador (sem IA; dados no localStorage)
```

Testes do backend (os marcados como `ignored` chamam os CLIs de verdade):

```bash
cd app/src-tauri && cargo test -- --include-ignored
```

## Gerar o executável

**Linux** (na própria máquina Linux, dentro de `app/`):

```bash
npm run tauri build -- --bundles deb        # .deb
npm run tauri build -- --bundles appimage   # .AppImage (baixa o linuxdeploy na 1ª vez)
```

**Windows:** o Tauri não faz compilação cruzada de forma confiável. Há duas opções:

1. Num PC com Windows: `npm install` e depois `npm run tauri build`. Saem um `.msi` e um instalador `.exe`.
2. Pelo GitHub: suba o projeto num repositório e rode o workflow **Build** (`.github/workflows/build.yml`, aba Actions → Run workflow). Ele gera os instaladores de Linux e Windows como artefatos.

Os arquivos saem em `app/src-tauri/target/release/bundle/`.

## Onde ficam os dados

Um único arquivo JSON, gravado de forma atômica e com backup (`.bak`) da versão anterior:

- Linux: `~/.local/share/com.medeiros.mygoals/mygoals.json`
- Windows: `%APPDATA%\com.medeiros.mygoals\mygoals.json`

## Estrutura

```
app/src/
  App.tsx              layout, atalhos, salvamento automático
  store.ts             estado (zustand): mapas, nós, ligações, desfazer/refazer
  graph.ts             progresso, bloqueios, layout automático (dagre)
  ai.ts                prompts dos 3 modos, schema da resposta
  components/          Canvas, GoalNode, LinkEdge, Inspector, AiPanel, Sidebar, Onboarding
  styles.css           sistema visual
app/src-tauri/src/
  storage.rs           leitura/gravação do JSON
  ai.rs                detecção e execução dos CLIs
```

## Créditos

O sistema visual segue a análise de design do Linear publicada em [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) (fundo quase preto, escada de superfícies, bordas finas e um único acento lavanda). Fontes: Inter e JetBrains Mono.
