# Quiz ETEADC — Design Gráfico

Quiz ao vivo, estilo Kahoot, para o 2º TDG da ETE Antônio Dourado Cavalcanti (até 40 estudantes).

- Site publicado pelo GitHub Pages a partir da pasta `docs/`.
- Banco de dados e login: Firebase (Firestore + Authentication). Os dados do projeto ficam em `docs/config.js` e as regras de segurança em `firestore.rules`.
- Tela do professor: endereço do site + `#professor`. Estudantes: endereço do site, PIN e apelido.
- O arquivo `perguntas.json`, que contém o gabarito, **não** fica neste repositório público. Ele é importado pela tela do professor e guardado no Firestore, onde só o professor lê.
