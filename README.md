# Quiz ETEADC — Design Gráfico

Quiz ao vivo, estilo Kahoot, para o 2º TDG da ETE Antônio Dourado Cavalcanti (até 100 estudantes).

- Site publicado pelo GitHub Pages a partir da pasta `docs/`.
- Banco de dados e login: Firebase (Firestore + Authentication). Os dados do projeto ficam em `docs/config.js` e as regras de segurança em `firestore.rules`.
- Tela do professor: endereço do site + `#professor`. Estudantes: endereço do site, PIN e apelido.
- O arquivo `perguntas.json`, que contém o gabarito, **não** fica neste repositório público. Ele é importado pela tela do professor e guardado no Firestore, onde só o professor lê.

## Como usar (professor)

1. Abra o endereço do site com `#professor` no final e entre com a conta Google autorizada.
2. **Minhas salas:** cada sala (turma, disciplina ou tema) tem o próprio banco de perguntas. Crie, renomeie ou exclua salas.
3. **Dentro da sala:**
   - defina o **tempo para responder** de cada nível (fácil, intermediário e difícil);
   - escolha a **segurança no celular**: pergunta como imagem (não dá para copiar) ou pergunta só no telão (o texto nem chega ao celular);
   - ative ou não o **bloqueio de quem sair da tela** durante a pergunta;
   - **marque as perguntas** que entram no quiz (a seleção fica salva);
   - crie, edite e exclua perguntas, ou importe um arquivo `.json`.
4. Clique em **Criar partida**.
