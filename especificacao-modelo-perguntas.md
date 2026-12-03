# Especificação do arquivo de perguntas do Quiz (ETEADC e IFAL)

Este documento define o formato do arquivo `.json` aceito pelo botão **Importar .json**, dentro de uma sala do quiz:

- ETEADC: `https://arthurlima-cmd.github.io/quiz-eteadc/#professor`
- IFAL: `https://arthurlima-cmd.github.io/quiz-ifal/#professor`

Os dois sites usam exatamente o mesmo formato.

Arquivos que acompanham esta especificação:

- `modelo-perguntas.json`: exemplo preenchido com uma pergunta de cada nível.
- `perguntas.schema.json`: JSON Schema para validar o arquivo antes de importar.

---

## 1. Estrutura geral

O arquivo é **um objeto JSON** com a lista `perguntas`:

```json
{
  "titulo": "Opcional: nome do conjunto",
  "perguntas": [ { ... }, { ... } ]
}
```

- Também é aceito um arquivo que seja **só a lista** (`[ { ... }, { ... } ]`). O formato com objeto é o recomendado.
- Salve o arquivo em **UTF-8**, para não perder acentos.
- O arquivo precisa ser um JSON válido. Não pode ter comentários (`//`) nem vírgula depois do último item.

## 2. Campos de cada pergunta

| Campo | Obrigatório | Tipo | Regra |
|---|---|---|---|
| `id` | Sim (recomendado) | texto | Único dentro do arquivo, sem espaços (ex.: `q01`, `poo-heranca-03`). Se faltar, o quiz cria um aleatório. |
| `ordem` | Não | número inteiro ≥ 1 | Posição na lista da sala. Se faltar, vale a posição no arquivo. |
| `nivel` | Sim | texto | Exatamente `"Fácil"`, `"Intermediário"` ou `"Difícil"`, com acento. Qualquer outra grafia vira `"Fácil"`. |
| `enunciado` | Sim | texto | Até 2.000 caracteres. Use `\n` para quebrar linha. |
| `alternativas` | Sim | lista de 5 textos | Exatamente 5, na ordem A, B, C, D, E. Sem a letra no início ("Texto", e não "A) Texto"). Até 400 caracteres cada. |
| `correta` | Sim | número inteiro | Índice da correta: `0` = A, `1` = B, `2` = C, `3` = D, `4` = E. |
| `justificativa` | Não | texto | Até 1.000 caracteres. Aparece no telão depois da resposta. |
| `fonte` | Não | texto | Até 200 caracteres. Ex.: `"Aula 03, slide 12"`. |

**Cuidado com o índice:** `correta` começa em zero. Uma resposta **C** é `"correta": 2`, e não 3.

**Campos que o quiz ignora:**

- `tempo`: o tempo de cada pergunta vem da configuração da sala (Fácil, Intermediário e Difícil).
- Qualquer outro campo fora da tabela acima.

## 3. Comportamento na importação

- As perguntas são **adicionadas à sala aberta**. Cada sala tem o próprio banco.
- Importar de novo um arquivo com o **mesmo `id`** na mesma sala **substitui** a pergunta. É assim que se corrige uma pergunta pelo arquivo.
- Se uma pergunta tiver erro, **nada é importado**, e o quiz mostra o número da pergunta com problema. Os erros possíveis são: falta de enunciado, número de alternativas diferente de 5, ou `correta` fora de 0 a 4.
- As perguntas novas já entram **marcadas** para a próxima partida.

## 4. Recomendações para a exibição

- **Enunciado:** até cerca de 900 caracteres cabe bem no projetor. A partir de 320 caracteres, o telão coloca o texto ao lado das alternativas.
- **Alternativas:** curtas (até ~120 caracteres) ficam melhores nos botões do celular.
- **Afirmações:** escreva I, II e III em linhas separadas com `\n`:
  `"...três afirmações:\nI. ...\nII. ...\nIII. ...\nEstá correto o que se afirma em"`
- **Código:** use texto simples com `\n` para as linhas. O quiz não aplica fonte monoespaçada nem destaque de código.
- **Imagens:** não são suportadas no arquivo. Descreva a situação em texto.

## 5. Regras de qualidade (para quem gera as perguntas)

1. **Uma única alternativa correta.** Nenhum distrator pode também ser considerado correto pela fonte.
2. **Nada de "todas as anteriores" nem "nenhuma das anteriores".** As alternativas devem ter tamanho e estrutura parecidos.
3. **Níveis:**
   - **Fácil:** conceito direto da fonte, reconhecimento simples.
   - **Intermediário:** aplicação ou interpretação (exemplo, código, cenário).
   - **Difícil:** situação contextualizada que integra conceitos. A raiz (texto-base + comando) deve ter **64 palavras ou mais**. Afirmações I, II e III são bem-vindas.
4. **Gabarito equilibrado:**
   - cada letra (A a E) aparece mais ou menos o mesmo número de vezes;
   - no máximo 2 perguntas seguidas com a mesma letra;
   - nada de padrões previsíveis.
5. **Rastreabilidade:** preencha `fonte` com o documento e a página ou slide de onde veio o conteúdo.
6. **Justificativa curta** (1 ou 2 frases), dizendo por que a correta está certa e, se couber, qual é o erro do distrator mais tentador.

## 6. Segurança

O arquivo contém o **gabarito**. Não compartilhe com os estudantes e não coloque em repositório público. Depois de importado, o gabarito fica no banco do quiz, que só o professor consegue ler.

## 7. Como validar antes de importar

- **Rápido:** cole o conteúdo em um validador de JSON (ex.: jsonlint.com) para conferir a sintaxe.
- **Completo:** valide com o esquema `perguntas.schema.json` (ex.: em jsonschemavalidator.net, cole o esquema à esquerda e o arquivo à direita).

---

## 8. Instrução pronta para o outro projeto

Copie o bloco abaixo nas instruções do projeto que vai gerar as perguntas:

```text
Gere as perguntas em um arquivo JSON (UTF-8) no formato do Quiz ETEADC/IFAL:

{
  "titulo": "<nome do conjunto>",
  "perguntas": [
    {
      "id": "q01",                      // único, sem espaços
      "ordem": 1,                       // inteiro, sequência
      "nivel": "Fácil",                 // exatamente "Fácil", "Intermediário" ou "Difícil"
      "enunciado": "<texto; use \n para quebrar linha>",
      "alternativas": ["<A>", "<B>", "<C>", "<D>", "<E>"],   // exatamente 5, sem "A)" no início
      "correta": 2,                     // 0=A, 1=B, 2=C, 3=D, 4=E
      "justificativa": "<1 ou 2 frases; aparece no telão>",
      "fonte": "<documento + página/slide>"
    }
  ]
}

Regras:
- JSON válido: sem comentários, sem vírgula sobrando, aspas duplas.
- Limites: enunciado até 2000 caracteres (ideal até 900); cada alternativa até 400 (ideal até 120); justificativa até 1000; fonte até 200.
- Uma única alternativa correta; nada de "todas/nenhuma das anteriores".
- Difícil: raiz contextualizada com 64 palavras ou mais; afirmações I, II e III em linhas separadas com \n.
- Gabarito equilibrado entre A–E, no máximo 2 seguidas com a mesma letra.
- Conteúdo só das fontes enviadas; preencher "fonte" em todas.
- Não incluir o campo "tempo" (o tempo vem da sala no quiz).
- Entregar também uma tabela-resumo: id, nível, letra correta e fonte.
```
