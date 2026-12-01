// Textos da história (ver LORE.md). Cada fala com `voz` vira um MP3 em sounds/voz/<chave>.mp3
// pelo script tools/vozes.mjs (ElevenLabs). Sem o MP3, o jogo só mostra o texto.

// Um bilhete por hora, deixado no balcão por atendentes de outros anos (fora de ordem de propósito).
export const BILHETES = [
  { de: 'R. — 2019', texto: 'Se você tá lendo isso, o Seu Antônio contratou outro.\n\nDecora TUDO agora. A primeira hora é sempre normal. Depois não é mais.\n\nOlha o relógio. Olha as placas. Olha as bombas.\nE não se acostuma.' },
  { de: 'Valdir — 2003', texto: 'Dia 3.\n\nAs regras são besteira. Liguei pra central por causa de uma placa torta e a mulher do outro lado sabia meu nome. Eu nunca falei meu nome.\n\nAmanhã eu não ligo mais.' },
  { de: 'Marta — 2011', texto: 'A regra 4 fui eu que escrevi.\n\nOntem um moço bateu no vidro pedindo água. Ele sabia o nome da minha mãe.\n\nEu não abri. Não abre. Não responde. Nem olha muito.' },
  { de: 'R. — 2019', texto: 'Às 4h o gerador desliga. É NORMAL.\nNão liga pra central por causa disso.\n\nLiga a lanterna (F) e faz a ronda igual.\n\nÉ a hora que ele chega mais perto.' },
  { de: 'Marta — 2011', texto: 'O caminhão encostou faz uma hora. Ninguém desceu.\nO farol tá apagado mas eu sinto que tá olhando pra cá.\n\nSe amanhã eu não aparecer, fala pro Seu Antônio que eu reportei tudo.\n\nTudo.' },
  { de: 'V.', texto: 'eu tô no telefone\n\nnão atende o orelhão. eu sei que você quer. eu também queria\n\nbate o ponto às 6 e vai embora sem olhar pra trás\n\n(o papel é novo. a letra é a do Valdir.)' },
];

// Bilhetes secretos, colados no orelhão quando você descobre anomalias suficientes (em qualquer partida).
export const SECRETOS = [
  { precisa: 12, de: 'Diário de B. Mendes — 14/03/1987', texto: 'Inauguração.\n\nUm freguês a pé, de terno, ficou parado entre as bombas a noite inteira. Não comprou nada.\n\nDisse que o posto nunca ia fechar, nem um dia, se sempre tivesse alguém acordado olhando.\n\nApertei a mão dele. Era fria igual à mangueira do diesel.' },
  { precisa: 23, de: '(sem assinatura)', texto: 'Vinte e três coisas podem mudar no posto.\n\nA vigésima quarta é quem está olhando.' },
];

// O que a central responde quando você liga. `ok` em ordem, uma por anomalia reportada na noite.
export const CENTRAL = {
  ok: [
    { chave: 'central_ok1', texto: 'Anotado. Bom olho.' },
    { chave: 'central_ok2', texto: 'Anotado. Você é melhor que o último.' },
    { chave: 'central_ok3', texto: 'Anotado. Ele não gostou disso.' },
    { chave: 'central_ok4', texto: 'Anotado. Continua olhando. Não para de olhar.' },
    { chave: 'central_ok5', texto: 'Anotado... Você me lembra alguém.' },
    { chave: 'central_ok6', texto: 'Anotado. Falta pouco. Não olha pro orelhão.' },
  ],
  falso: [
    { chave: 'central_falso1', texto: 'Não tem nada aí. Ainda.' },
    { chave: 'central_falso2', texto: 'Você tá vendo coisa. Ou ele tá te mostrando.' },
    { chave: 'central_falso3', texto: 'Não liga à toa. Ele percebe.' },
  ],
};

export const FALAS = {
  cliente1: { texto: 'Moço... abre aqui rapidinho. Só um copo d\'água.' },
  cliente2: { texto: 'Eu sei que você tá me vendo.' },
  orelhao: { texto: 'Por que você atendeu?' },
  final_bom: { texto: 'Tudo tranquilo essa noite?' },
  final_ruim: { texto: 'Tudo tranquilo essa noite?' },
};

// Textos das telas de final.
export const FINAIS = {
  bom: 'O sol nasceu. Seu Antônio chegou com o pão e perguntou: "Tudo tranquilo essa noite?"\nVocê disse que sim. No balcão, um bilhete com a letra dele:\n\n"Meu pai fez um trato em 87. O posto precisa de alguém olhando. Você olhou. Amanhã às 22h?"',
  ruim: 'O sol não nasceu. O telefone vermelho tocou, e a voz do outro lado era a sua: "Tudo tranquilo essa noite?"\n\nNa noite seguinte, um novato encontrou um bilhete no balcão. A letra era sua:\n"Se você tá lendo isso, o Seu Antônio contratou outro."',
};
