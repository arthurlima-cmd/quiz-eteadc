// ============================================================
//  CONFIGURAÇÃO DO QUIZ — edite só este arquivo
// ============================================================

// 1) Cole aqui o objeto firebaseConfig do seu projeto
//    (Console do Firebase > Configurações do projeto > Seus apps > App da Web)
export const firebaseConfig = {
  apiKey: "AIzaSyCh03Bk3vsAzglsuVGYqula1twveE-Kr08",
  authDomain: "quiz-eteadc.firebaseapp.com",
  projectId: "quiz-eteadc",
  storageBucket: "quiz-eteadc.firebasestorage.app",
  messagingSenderId: "857879276106",
  appId: "1:857879276106:web:f82828cee7eeb33c7c54b3"
};

// 2) E-mail(s) Google que podem abrir a tela do professor.
//    Use o mesmo e-mail no arquivo firestore.rules (regras do Firestore).
export const PROFESSOR_EMAILS = ["arthur.lima@ufape.edu.br"];

// 3) Limite de estudantes por partida
export const MAX_JOGADORES = 100;
