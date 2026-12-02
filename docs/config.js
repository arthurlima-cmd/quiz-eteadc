// ============================================================
//  CONFIGURAÇÃO DO QUIZ — edite só este arquivo
// ============================================================

// 1) Cole aqui o objeto firebaseConfig do seu projeto
//    (Console do Firebase > Configurações do projeto > Seus apps > App da Web)
export const firebaseConfig = {
  apiKey: "COLE_AQUI",
  authDomain: "SEU-PROJETO.firebaseapp.com",
  projectId: "SEU-PROJETO",
  storageBucket: "SEU-PROJETO.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:0000000000000000"
};

// 2) E-mail(s) Google que podem abrir a tela do professor.
//    Use o mesmo e-mail no arquivo firestore.rules.
export const PROFESSOR_EMAILS = ["seu.email@gmail.com"];

// 3) Limite de estudantes por partida
export const MAX_JOGADORES = 40;
