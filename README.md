# Chronos

Chronos e um simulador geopolítico onde cada civilização viva e controlada por um agente autônomo com IA (DeepSeek), e o jogador atua como observador.

Este README documenta:
- Como rodar
- Como a IA toma decisões
- O que aprendemos durante o projeto
- Como chegamos aos resultados da simulação
- Melhorias e correções implementadas

## 1. Visão geral do projeto

Cada turno possui o fluxo:
1. Carrega estado atual do mundo (SQLite).
2. Aplica eventos globais e tick de recursos.
3. Cada civilização viva decide uma ação via agente IA.
4. Motor aplica decisões (guerra, diplomacia, expansão, investimentos).
5. Persistência de snapshot do mundo + decisões + diário narrativo.
6. UI exibe mapa, feed global, diário e painéis de civilização.

## 2. Como rodar localmente

1. Instale dependências:

```bash
npm install
```

2. Crie/edite `.env.local`:

```bash
DEEPSEEK_API_KEY=sk-your-key
CHRONOS_SEED=12345
CHRONOS_CIV_COUNT=6
CHRONOS_AUTO_TICK=true
CHRONOS_TICK_INTERVAL=5000
CHRONOS_ALWAYS_PRO=false
```

3. Rode o projeto:

```bash
npm run dev
```

4. Abra:
- Observer: `http://127.0.0.1:3000`
- TV Mode: `http://127.0.0.1:3000/tv`

## 3. Tomada de decisão da IA

Cada agente recebe:
- Estado da civilização (recursos, guerras, estabilidade, território)
- Relações diplomáticas
- Inteligência dos outros agentes vivos
- Eventos recentes do mundo
- Memória de diário relevante
- Arquétipo de personalidade (conqueror, merchant, isolationist, diplomat, zealot)

O agente responde em JSON estruturado:
- `action`
- `targets`
- `reasoning_summary`
- `diary_entry`
- `diary_importance`
- `diary_tags`

### Ações válidas
- `expand`
- `fortify`
- `trade`
- `propose_alliance`
- `declare_war`
- `sue_for_peace`
- `invest_economy`
- `invest_military`
- `idle`

## 4. Aprendizados e correções importantes

Durante a construção, observamos comportamentos reais dos modelos e evoluímos o motor:

### 4.1 Normalização de ações da IA
Problema: modelos retornavam ações fora do enum (`propose_trade`, `Recruit`, `war`, etc.).

Solução:
- Parser robusto com aliases/sinônimos para mapear ações para o conjunto válido.
- Fallback seguro em casos realmente inválidos.

Impacto:
- Redução drástica de decisões descartadas.
- Menos turnos desperdiçados em `idle` por erro de schema.

### 4.2 Resolução de alvo por nome -> id
Problema: IA retornava alvo como nome (`"Aurelian Reach"`) em vez de id (`aurelian`).

Solução:
- Normalização de `targets` para aceitar id, slug ou nome e converter para id.

Impacto:
- Guerras, alianças e comércio passaram a aplicar corretamente no motor.

### 4.3 Prompt mais restritivo
Problema: respostas fora do contrato.

Solução:
- Prompt passou a listar explicitamente ações permitidas e ids válidos de alvos.

Impacto:
- Menos ambiguidade e maior consistência no output.

### 4.4 Avanço em lote de turnos
Melhoria:
- API `POST /api/simulation/tick` aceita `{"turns": N}` com limite de 250.
- UI recebeu botão `+250 turns`.
- Ajuste de concorrência no front para não perder clique de lote quando há tick em andamento.

Impacto:
- Simulações longas executadas rapidamente e com menos intervenção manual.

### 4.5 Comida negativa (corrigido)
Problema: civilizações podiam ficar com `food < 0`.

Solução:
- Clamp de comida em `>= 0`.
- Fome continua existindo via penalidade de população/estabilidade quando há déficit.

Impacto:
- Estado econômico mais coerente (sem recursos negativos absurdos).
- Pressão de sobrevivência preservada no gameplay.

### 4.6 Modo TV e UX de observação
Implementado:
- Rota `/tv` com visual de transmissão contínua.
- Feed narrativo vivo + ranking.
- Mapa com zoom/pan/reset e fit automático.
- Correção de layout para evitar painéis esticando e rolagem excessiva.

## 5. Como chegamos aos resultados da simulação

Metodologia usada no desenvolvimento:
1. Rodamos simulações curtas para validar contrato de decisão.
2. Inspecionamos logs de decisões por turno (ação, tokens, fallback, reasoning).
3. Corrigimos parsing, prompt e aplicação de efeitos no motor.
4. Rodamos simulações longas (lote de turnos) para observar comportamento emergente.
5. Ajustamos economia, diplomacia e UX com base nos padrões observados.

Padrões emergentes observados:
- Arquétipos isolationist tendem a fortificar/investir internamente.
- Merchant tende a priorizar trade e estabilidade econômica.
- Conqueror tende a expansão e conflitos no early/mid game.
- Diplomat insiste em alianças mesmo sob baixa reciprocidade inicial.

## 6. Banco e dados

- SQLite local: `data/chronos.db`
- Tabelas principais:
  - snapshots de mundo
  - decisões dos agentes
  - diário narrativo
  - eventos globais

Para resetar:
1. Pare o servidor.
2. Remova `data/chronos.db*`.
3. Suba novamente (`npm run dev`).

## 7. Comandos úteis

```bash
npm run dev
npm test
npm run build
npm audit
```

## 8. Configurações de ambiente

- `DEEPSEEK_API_KEY`: chave da IA
- `CHRONOS_SEED`: seed do mapa
- `CHRONOS_CIV_COUNT`: 4 a 8 civilizações
- `CHRONOS_AUTO_TICK`: `true`/`false`
- `CHRONOS_TICK_INTERVAL`: intervalo de auto tick em ms
- `CHRONOS_ALWAYS_PRO`: força modelo pro em todos os agentes

## 9. Estado atual

Projeto operacional com:
- Simulação autônoma
- Dashboard Observer
- Modo TV
- Decisão multiagente persistida
- Lote de turnos via API
- Regras de economia e diplomacia estáveis para exploração
