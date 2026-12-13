# MyGoals

Planejador visual de metas de vida. Você planeja **de trás para frente**: começa pelo destino (a visão, à esquerda do mapa) e vai desdobrando o que precisa até chegar nas ações de hoje (à direita). As trajetórias podem ser lineares ou não lineares, com bifurcações, caminhos alternativos e pré-requisitos.

Desktop para **Linux e Windows** (Tauri 2 + React + React Flow). Os dados ficam só no seu computador.

## Como usar

- **Primeira vez:** responda as 3 perguntas (Onde quero chegar? O que gostaria de fazer da vida? Com o que gostaria de trabalhar?) e o primeiro esboço do mapa é criado.
- **Criar itens:** use a paleta embaixo (os tipos menos usados ficam em **Mais**), dê um duplo clique no fundo ou use os atalhos.
- **Selecionar vários:** arraste no fundo do mapa para desenhar uma caixa de seleção, ou use Ctrl/Shift + clique. Depois é só arrastar qualquer um para mover todos juntos. Com vários selecionados, os detalhes permitem mudar área e status de todos, duplicar (`Ctrl+D`) ou excluir. Para mover a tela: Espaço + arrastar, ou o botão do meio/direito do mouse.
- **Quebrar uma meta:** selecione o item e aperte **Tab**. Isso cria, à direita, uma parte menor já ligada a ele (Visão → Meta grande → média → pequena → Ação).
- **Ligar itens:** toda seta se lê como **"precisa de"**. Arraste da bolinha à direita de um item até o item de que ele precisa. Clique na ligação para mudar o tipo:
  - *Precisa de*: o progresso das partes sobe automaticamente até a visão.
  - *Precisa antes*: o item mostra "Aguardando" até o outro ser concluído.
  - *Alternativa a*: plano B, com linha pontilhada.
- **Decisões:** use um nó *Decisão* com várias ligações saindo dele, e escreva a condição de cada caminho no rótulo da ligação.
- **Mapas:** crie vários na barra lateral, por exemplo três versões alternativas da sua vida.
- **Áreas da vida:** clique numa área na barra lateral para destacá-la no mapa.
- **Tags:** até 3 por card, cada uma com uma cor (ex.: "Precisa de Pós", "Urgente"). Crie digitando no campo **Tags** dos detalhes; as tags ficam numa biblioteca compartilhada entre todos os mapas. Clique numa tag do card para renomear, trocar a cor ou excluir (vale para todos os cards). Na barra lateral, clique numa tag para destacar no mapa os cards que a têm.

### Tipos de card

| Tipo | Para quê | Progresso |
|---|---|---|
| **Visão** | Onde você quer chegar | Média das partes |
| **Meta** (grande, média, pequena) | Um resultado concreto, de 3–10 anos até um trimestre | Média das partes |
| **Ação** / **Hábito** / **Marco** | Algo para fazer, repetir ou um ponto de checagem | Concluído ou não |
| **Lista** | Vários mini itens marcáveis dentro do mesmo card (ex.: passos de uma inscrição) | Itens marcados / total |
| **Indicador** | Um número rumo a um alvo (R$ guardados, livros lidos, kg), com botões − e + no card | Atual / alvo |
| **Decisão** | Uma bifurcação, com um caminho por ligação | Média das partes |
| **Nota** | Ideia, reflexão ou lembrete solto | — |
| **Recurso** | Curso, livro, link ou pessoa; o link abre no navegador | — |
| **Obstáculo** | O que pode atrapalhar, com o plano B | — |

Notas, recursos e obstáculos são informativos: não têm status e não entram na média de progresso.

### Atalhos

O botão **Atalhos**, no canto inferior esquerdo do mapa, mostra todos.

| Tecla | Ação |
|---|---|
| `V` `1` `2` `3` `A` `H` `T` | Visão, Meta grande/média/pequena, Ação, Hábito, Lista |
| `K` `D` `I` `N` `R` `O` | Marco, Decisão, Indicador, Nota, Recurso, Obstáculo |
| `Tab` | Quebrar o item selecionado em partes |
| `L` / `F` | Organizar automaticamente / Enquadrar tudo |
| `Ctrl+A` / `Ctrl+D` | Selecionar tudo / Duplicar seleção |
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
| **Planejamento** | Quebra metas em metas médias, pequenas, marcos, ações, listas (já com os itens) e obstáculos, já conectados. Você aceita uma por uma ou todas. |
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
