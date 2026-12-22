/// Todos os textos do app, em PT-BR (UI-03): nenhuma tela escreve texto próprio.
///
/// As frases do Pip têm até 100 caracteres e nunca culpam, ameaçam nem apressam (MAS-03, MAS-07).
/// Onde a web já tem a frase, ela é a mesma.
abstract final class T {
  static const appName = 'Pawnly';

  // ---- abas ----
  static const tabsLabel = 'Navegação do app';
  static const tabHome = 'Início';
  static const tabTrail = 'Trilha';
  static const tabTrain = 'Treinar';
  static const tabProgress = 'Progresso';

  // ---- geral ----
  static const loading = 'Carregando…';
  static const loadError = 'Não deu para carregar agora.';
  static const retry = 'Tentar de novo';
  static const cancel = 'Cancelar';
  static const licenses = 'Licenças';
  static const licensesSubtitle = 'Código aberto';
  static const close = 'Fechar';
  static const licensesEngine =
      'O Pawnly é livre, sob a licença MIT.\n\n'
      'O computador adversário é o Stockfish, pelo plugin stockfish 1.8.1, sob a GNU General Public License '
      'versão 3, como componente separado. Você tem o direito de receber o código-fonte, estudá-lo, mudá-lo e '
      'redistribuí-lo.\n\n'
      'Código-fonte:\nhttps://github.com/ArjanAswal/stockfish\nhttps://github.com/official-stockfish/Stockfish\n\n'
      'Texto da licença:\nhttps://www.gnu.org/licenses/gpl-3.0.html';
  static const themeTitle = 'Tema';
  static const themeLight = 'Claro';
  static const themeDark = 'Escuro';
  static const themeAuto = 'Automático';
  static const aulaPausar = 'Pausar';
  static const aberturaRepetir = 'Repetir';
  static const aberturaVoltar = 'Voltar um lance';
  static const aberturaAvancar = 'Avançar um lance';
  static const aberturaPular = 'Pular para o treino';
  static const aberturaTreinar = 'Treinar esta variação';
  static const aberturaComeco = 'Começo';
  static const aberturaIdeia = 'Ideias-chave';
  static String aberturaPip(String name) => 'Primeiro eu mostro a variação $name. Depois é a sua vez.';
  static String aberturaNaPartida(String name, String? variation) => variation == null ? name : '$name: $variation';
  static const aulaContinuar = 'Continuar';
  static const aulaRepetir = 'Mostra de novo';
  static const aulaPorque = 'Por quê?';
  static const aulaVelocidade = 'Velocidade da voz';
  static String aulaRitmo(double ritmo) => ritmo < 1 ? 'Devagar' : (ritmo > 1 ? 'Rápido' : 'Normal');
  static const previousStep = 'Passo anterior';
  static const soundsLabel = 'Som das peças';
  static const playLesson = 'Jogar esta lição';
  static const backHome = 'Voltar ao início';
  static const dailyTitle = 'Lance do dia';
  static const dailyOpen = 'Mate em 1 · 1 minuto';
  static const dailyDone = 'Resolvido hoje';
  static const dailyWhite = 'Brancas jogam e dão mate';
  static const dailyBlack = 'Pretas jogam e dão mate';
  static const dailyBoard = 'Tabuleiro do lance do dia';
  static const dailyGo = 'Um lance só e acaba. Valendo!';
  static const dailyLate = 'O minuto passou, mas o mate continua lá.';
  static const dailyWrong = 'Esse não dá mate. Olhe por onde o rei foge.';
  static String dailySolved(int seconds) => 'Mate! Resolvido em $seconds s.';
  static const roadmapTitle = 'Caminho até Grande Mestre';
  static const roadmapOpen = 'Ver o roteiro';
  static const roadmapWhere = 'Onde você está';
  static String roadmapPhase(int n, int total, String title) => 'Fase $n de $total · $title';
  static String roadmapByRating(int rating) => 'Pela faixa do rating $rating que você informou.';
  static const roadmapByGoals = 'Pela primeira fase com meta aberta. Se você já tem rating, informe.';
  static const roadmapRating = 'Seu rating FIDE ou de clube';
  static const roadmapSave = 'Salvar';
  static const roadmapClear = 'Apagar rating';
  static const roadmapRatingInvalid = 'Use um número de 100 a 3000.';
  static String roadmapRange(int from, int? to) =>
      to == null ? 'Rating $from ou mais' : (from == 0 ? 'Rating até ${to - 1}' : 'Rating de $from a ${to - 1}');
  static String roadmapCount(int done, int total) => '$done de $total metas';
  static String roadmapMeasured(int current, int target) => '$current de $target · o Pawnly marca sozinho';
  static const roadmapGoals = 'Metas';
  static const roadmapStudy = 'O que estudar';
  static const roadmapVolume = 'Quanto praticar (estimativa)';
  static const roadmapInApp = 'No Pawnly';
  static const roadmapOutOfApp = 'Sem cobertura no app: aqui o trabalho é fora dele.';
  static const roadmapOutside = 'Fora do Pawnly';
  static const roadmapBooks = 'Livros';
  static String roadmapBook(String title, String author) => '$title, de $author';
  static const roadmapActions = {
    'licoes': 'Lições',
    'quebra-cabecas': 'Quebra-cabeças',
    'aberturas': 'Aberturas',
    'partida': 'Jogar',
  };
  static const roadmapSources = 'Fontes oficiais';
  static String roadmapChecked(String date) => 'Conferido em $date';

  static const reviewTitle = 'Revisão dos erros';
  static const reviewBoard = 'Tabuleiro da revisão';
  static String reviewDue(int count) => count == 1 ? '1 posição para rever' : '$count posições para rever';
  static String reviewLeft(int count) => count == 1 ? 'Falta 1 posição' : 'Faltam $count posições';
  static const reviewAsk = 'Você já errou aqui. Qual é o lance?';
  static const reviewArrow = 'Quase! A seta mostra o caminho.';
  static const reviewClean = 'De primeira! Essa volta mais tarde.';
  static const reviewAgain = 'Agora foi. Daqui a dois dias a gente revê.';
  static const reviewEmpty = 'Nada para rever hoje. Volte depois!';
  static const reviewNext = 'Seguir';
  static const albumTitle = 'Caderno do clube';
  static String albumCount(int done, int total) => '$done de $total figurinhas';
  static String stickerGot(String title) => 'Figurinha colada: $title';
  static String stickerMissing(String title) => 'Falta a figurinha: $title';
  static const stagesTitle = 'O Pip evolui';
  static const stageHave = 'Já liberado';
  static String stageNeed(int count) => count == 1 ? 'Falta 1 lição' : 'Faltam $count lições';
  static const stageNames = ['Peão', 'Cachecol', 'Óculos', 'Chapéu', 'Capa', 'Dama'];
  static const castTitle = 'Os colegas';
  static const cast = [
    ('p', 'Pip, o peão', 'Ando reto, capturo de lado.'),
    ('n', 'Nina, o cavalo', 'Pulo por cima de todo mundo.'),
    ('b', 'Bento, o bispo', 'Só ando na minha cor.'),
    ('r', 'Tuca, a torre', 'Reto e sem curva.'),
    ('q', 'Dora, a dama', 'Vou para qualquer lado.'),
    ('k', 'Otto, o rei', 'Um passo por vez, com cuidado.'),
  ];
  static const _pieceNames = {'p': 'o peão', 'n': 'o cavalo', 'b': 'o bispo', 'r': 'a torre', 'q': 'a dama', 'k': 'o rei'};
  static String costCaptured(String piece, String square) => 'Se jogar isso, perde ${_pieceNames[piece]} em $square.';
  static String costMate(String square) => 'Cuidado: depois desse lance vem mate em $square.';
  static String costLoses(String piece, String square) => 'Esse lance deixa o adversário levar ${_pieceNames[piece]} em $square.';
  static const aulaPular = 'Pular';
  static const aulaMudo = 'Mudo';
  static const aulaComSom = 'Com som';
  static const aulaVozAparelho = 'Voz do aparelho.';
  static const offlineNotice = 'Offline. O que já foi baixado continua funcionando.';
  static const noMovesYet = 'Nenhum lance ainda';
  static String movesLabel(String moves) => moves.isEmpty ? 'Lances: nenhum ainda' : 'Lances: $moves';
  static String pendingCount(int count) =>
      count == 1 ? '1 atividade esperando a rede' : '$count atividades esperando a rede';

  // ---- tabuleiro ----
  static const boardLabel = 'Tabuleiro de xadrez';
  static String squarePiece(String square, String piece) => '$square, $piece';
  static String squareEmpty(String square) => '$square, vazia';
  static String squareDest(String name) => '$name, lance possível';
  static const pieceNames = {
    'wp': 'peão branco',
    'wn': 'cavalo branco',
    'wb': 'bispo branco',
    'wr': 'torre branca',
    'wq': 'dama branca',
    'wk': 'rei branco',
    'bp': 'peão preto',
    'bn': 'cavalo preto',
    'bb': 'bispo preto',
    'br': 'torre preta',
    'bq': 'dama preta',
    'bk': 'rei preto',
  };
  static const promotionTitle = 'Promover o peão a';
  static const promotionNames = {'q': 'Dama', 'r': 'Torre', 'b': 'Bispo', 'n': 'Cavalo'};
  static const toMove = {'white': 'Brancas jogam', 'black': 'Pretas jogam'};
  static const colorNames = {'white': 'Brancas', 'black': 'Pretas'};
  static const illegalMove = 'Esse lance não é permitido. A peça voltou para a casa dela.';

  // ---- entrar e criar conta ----
  static const loginTitle = 'Entrar';
  static const signupTitle = 'Criar conta';
  static const authSubtitle = 'A mesma conta do site, o mesmo progresso';
  static const loginPip = 'Entre com a conta do site e continue de onde parou.';
  static const signupPip = 'Crie a conta e leve o seu progresso para qualquer aparelho.';
  static const email = 'E-mail';
  static const emailHint = 'voce@exemplo.com';
  static const password = 'Senha';
  static const passwordNote = 'Pelo menos 8 caracteres.';
  static const age13 = 'Tenho 13 anos ou mais';
  static const noRecovery = 'Ainda não há recuperação de senha por e-mail. Guarde a sua em lugar seguro.';
  static const loginSubmit = 'Entrar';
  static const signupSubmit = 'Criar conta';
  static const toSignup = 'Criar conta';
  static const toLogin = 'Já tenho conta';
  static const sessionExpired = 'Sua sessão terminou. Entre de novo para continuar; nada do que você fez foi apagado.';
  static const needEmail = 'Digite o seu e-mail.';
  static const needPassword = 'Digite a sua senha.';
  static const shortPassword = 'A senha precisa de pelo menos 8 caracteres.';
  static const needAge13 = 'Para criar a conta, marque "Tenho 13 anos ou mais".';

  /// A frase de cada código de erro da api. A tela nunca mostra o `message` do servidor.
  static String apiError(String code, {int? retryAfterSec}) => switch (code) {
    'invalid_credentials' => 'E-mail ou senha incorretos',
    'signup_failed' => 'Não foi possível criar a conta com esses dados',
    'too_many_attempts' => retryAfterSec == null
        ? 'Muitas tentativas. Espere alguns minutos e tente de novo.'
        : 'Muitas tentativas. Tente de novo em ${(retryAfterSec / 60).ceil()} min.',
    'validation_error' => 'Confira o e-mail e a senha (de 8 a 128 caracteres).',
    'rate_limited' => 'Muitos pedidos em pouco tempo. Espere um instante e tente de novo.',
    'invalid_token' => 'Sua sessão terminou. Entre de novo para continuar.',
    'not_found' => 'Não achei isso por aqui.',
    'not_implemented' => 'Esta parte ainda não está disponível no servidor.',
    _ => 'Algo não saiu como esperado. Tente de novo.',
  };
  static const networkError = 'Sem conexão com o servidor. Confira a internet e tente de novo.';

  // ---- início ----
  static String greeting(int hour) => hour < 12 ? 'Bom dia' : (hour < 18 ? 'Boa tarde' : 'Boa noite');
  static const weekdayNames = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  static const monthNames = [
    'janeiro',
    'fevereiro',
    'março',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
  ];
  static String dateLine(DateTime date) =>
      '${weekdayNames[date.weekday - 1]}, ${date.day} de ${monthNames[date.month - 1]}';
  static const homePipWelcome = 'Que bom ver você por aqui! A primeira lição leva uns 3 minutos.';
  static const homePipActiveToday = 'Hoje já teve lance. Quando quiser, tem mais tabuleiro esperando.';
  static const homePipComeBack = 'Bom ver você de novo! Um lance hoje e a sequência continua.';
  static String streakLabel(int count) => count == 1 ? 'dia seguido' : 'dias seguidos';
  static String streakFull(int count) => '$count ${streakLabel(count)}';
  static const goal = 'Meta de hoje: 1 atividade';
  static const goalDone = 'Meta de hoje cumprida';
  static const weekdays = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  static String weekLabel(int count) => 'Dias com atividade nesta semana: $count de 7';
  static String continueLesson(int number) => 'Continuar a lição $number';
  static String startLesson(int number) => 'Começar a lição $number';
  static String lessonDetailInProgress(String title, int step, int total, int minutes) =>
      '$title · passo $step de $total · $minutes min';
  static String lessonDetail(String title, int minutes) => '$title · $minutes min';
  static const trailAllDone = 'Trilha concluída';
  static const trailAllDoneDetail = 'Reveja qualquer lição quando quiser';
  static const dailyPuzzle = 'Quebra-cabeça do dia';
  static String yourRating(int rating) => 'Seu rating: $rating';
  static const trainOpening = 'Treinar abertura';
  static String variationsSeen(int seen, int total) =>
      total == 1 ? '$seen de 1 variação' : '$seen de $total variações';
  static const playCpu = 'Jogar contra o computador';
  static String levelLine(int level, String name) => 'Nível $level · $name';
  static const yourTrail = 'Sua trilha';
  static String trailSummary(String level, int done, int total) => '$level · $done de $total';

  // ---- trilha ----
  static String lessonsCount(int done, int total) => total == 1 ? '$done de 1 lição' : '$done de $total lições';
  static const trailProgress = 'Progresso da trilha';
  static String levelCount(int done, int total) => '$done de $total';
  static String lessonDone(int minutes) => '$minutes min · concluída';
  static String lessonInProgress(int minutes, int step, int total) => '$minutes min · passo $step de $total';
  static String lessonAvailable(int minutes) => '$minutes min · disponível';
  static String lessonLocked(String title) => 'Conclua "$title" antes';
  static const trailEmptyPip = 'A trilha ainda não tem lições por aqui. Volte daqui a pouco.';
  static String lockedPip(String title) => 'Antes desta lição vem "$title". Vamos por ela?';
  static String goToLesson(String title) => 'Ir para "$title"';
  static const trailLevelNames = {'iniciante': 'Iniciante', 'intermediario': 'Intermediário', 'avancado': 'Avançado'};

  // ---- lição ----
  static String stepOf(int step, int total) => 'Passo $step de $total';
  static const closeLesson = 'Fechar lição';
  static String lessonBoard(String title, int step) => 'Lição $title, passo $step';
  static const stepsDone = 'Passos concluídos';
  static const hint = 'Dica';
  static const redo = 'Refazer';
  static const typeMove = 'Digite o lance';
  static const typeMoveHint = 'ou digite: Cf3';
  static const playTyped = 'Jogar';
  static const unreadableMove = 'Não entendi esse lance. Tente algo como Cf3 ou g1f3.';
  static const lessonDoneTitle = 'Lição concluída';
  static const lessonDonePip = 'Lição concluída! Hoje já conta na sua sequência.';
  static const savedOnDevice = 'Guardada no aparelho. A sequência atualiza quando a rede voltar.';
  static String nextLesson(String title) => 'Próxima lição: $title';
  static const backToTrail = 'Voltar à trilha';
  static const lessonMissingPip = 'Não achei essa lição, mas a trilha tem outras esperando.';
  static String trailLevelDonePip(String title) => 'Você concluiu o nível $title da trilha. Que conquista!';
  static String levelUpPip(int level, String name) => 'Você subiu para o nível $level, $name. Que conquista!';

  // ---- treinar ----
  static const trainTitle = 'Treinar';
  static const trainSubtitle = 'Escolha um treino';
  static const puzzles = 'Quebra-cabeças';
  static String puzzlesDetail(int rating, int solved) =>
      solved == 1 ? 'Rating $rating · 1 resolvido' : 'Rating $rating · $solved resolvidos';
  static const openings = 'Aberturas';
  static const playCpuDetail = 'Oito níveis, do Aprendiz ao Mestre';
  static const gameInProgress = 'Partida em andamento';

  // ---- quebra-cabeça ----
  static const puzzleTitle = 'Quebra-cabeça';
  static String mateIn(int moves) => 'Mate em $moves';
  static String ratingPill(int rating) => 'Rating $rating';
  static String ratingGain(int delta) => '+$delta';
  static String findBest(String color) => 'Encontre o melhor lance para as $color.';
  static const puzzleWrongPip = 'Não foi dessa vez, tente de novo.';
  static const puzzleSolvedClean = 'Resolvido sem ajuda!';
  static const puzzleSolvedMate = 'Xeque-mate, resolvido sem ajuda!';
  static const puzzleSolvedRetry = 'Resolvido! Insistir também é treino.';
  static const puzzleSolvedHint = 'Resolvido com a dica. Da próxima, o caminho já é conhecido.';
  static const puzzleWaitingNetwork = 'Resolvido e guardado no aparelho. O rating atualiza quando a rede voltar.';
  static String misses(int count) => 'Erros: $count';
  static String puzzleSource(String license) => 'Fonte: Lichess · ${license == 'CC0-1.0' ? 'CC0' : license}';
  static const next = 'Próximo';
  static const noPuzzlesTitle = 'Nenhum baixado';
  static const noPuzzlesOfflinePip = 'Sem internet e sem quebra-cabeças baixados, conecte-se para baixar 20.';
  static const noPuzzlesPip = 'Os quebra-cabeças do seu nível acabaram por agora. A trilha tem lições prontas.';
  static const seeTrail = 'Ver a trilha';

  // ---- aberturas ----
  static const openingsSubtitle = 'A CPU varia, você aprende';
  static String youPlay(String color) => 'Você joga de $color';
  static String openingRow(String color, String level, String seen) => 'De $color · $level · $seen';
  static const noOpeningsPip = 'As aberturas ainda não chegaram por aqui. Enquanto isso, a trilha tem lições.';
  static String variationDrawn(String name, String tip) => 'Variação sorteada: $name, $tip';
  static String variationChosen(String name, String tip) => 'Variação escolhida: $name, $tip';
  static String openingBoard(String name) => 'Posição da abertura $name';
  static String yourMove(String san) => 'Seu lance, $san.';
  static String cpuPlayed(String san, String variation) => 'CPU jogou $san ($variation)';
  static const cpu = 'CPU';
  static const cpuThinking = 'A CPU vai jogar o lance da variação.';
  static const yourTurnOpening = 'Sua vez: jogue o lance da linha.';
  static const offBookTitle = 'Esse lance sai do livro.';
  static String offBookMove(String numbered, String why) => 'No livro: $numbered. $why';
  static const undo = 'Desfazer';
  static const continueAnyway = 'Continuar mesmo assim';
  static const trainAnother = 'Treinar outra variação';
  static const chooseVariation = 'Escolher a variação';
  static const repeatVariation = 'Repetir esta variação';
  static const lineDoneTitle = 'Linha concluída';
  static const lineLeftTitle = 'Treino encerrado';
  static String lineDonePip(String name) => 'Fim da linha! A variação $name agora conta como vista.';
  static const lineLeftPip = 'Você saiu do livro, então esta variação ainda não conta como vista.';
  static const lineMoves = 'Lances da linha';
  static const keyIdeas = 'Ideias principais';
  static const variationsTitle = 'Variações do repertório';
  static const variationSeen = 'vista';
  static const variationNew = 'nova';
  static const variationCurrent = 'em treino';
  static const backToOpenings = 'Voltar às aberturas';

  // ---- partida ----
  static const gameTitle = 'Contra o computador';
  static const noSavedGame = 'Nenhuma partida salva';
  static const noGamePip = 'Nenhuma partida por aqui ainda, vamos jogar a primeira?';
  static const yourColor = 'Sua cor';
  static const colorWhite = 'Brancas';
  static const colorBlack = 'Pretas';
  static const colorRandom = 'Aleatório';
  static const cpuLevel = 'Rating do computador';
  static String levelOption(String rating) => 'Rating $rating';
  static String cpuRating(String rating) => 'Computador $rating';
  static const ratingNote = 'Ratings aproximados, na escala dos motores, não o FIDE. ~800 e ~1100 são estimativas.';
  static const startGame = 'Começar a partida';
  static const yourTurn = 'Sua vez';
  static const cpuTurn = 'Pensando';
  static const computerThinking = 'O computador está pensando…';
  static String gameBoard(String turn) => 'Partida em andamento, $turn';
  static String cpuAtRating(String rating) => 'Computador com rating $rating. Boa sorte!';
  static const takeBack = 'Voltar';
  static const resign = 'Desistir';
  static const resignConfirm = 'Desistir desta partida?';
  static const no = 'Não';
  static const yes = 'Sim';
  static const engineFailed = 'O computador não respondeu';
  static const gameOverTitle = 'Partida encerrada';
  static const results = {'win': 'Vitória', 'loss': 'Derrota', 'draw': 'Empate'};
  static const reasons = {
    'checkmate': 'Xeque-mate',
    'stalemate': 'Afogamento',
    'threefold': 'Tripla repetição',
    'fifty_moves': 'Regra dos 50 lances',
    'insufficient_material': 'Material insuficiente',
    'resignation': 'Desistência',
  };
  static const gamePips = {
    'win': 'Boa partida! Essa vitória é sua.',
    'loss': 'Boa partida. Cada jogo ensina um pouco, vamos de novo quando quiser.',
    'draw': 'Empate! Foi uma partida equilibrada.',
  };
  static const gameMoves = 'Lances da partida';
  static const newGame = 'Nova partida';
  static const backToTrain = 'Voltar ao treino';

  // ---- progresso ----
  static const progressTitle = 'Seu progresso';
  static const syncedNow = 'Sincronizado agora';
  static const newAccount = 'Conta nova';
  static const upToDate = 'Em dia';
  static const waitingNetwork = 'Esperando a rede';
  static const sleepyPip = 'Hoje ainda não teve lance, um quebra-cabeça rápido segue a sequência.';
  static String streakRecord(int count, int best) => '${streakLabel(count)} · recorde $best';
  static const lessons = 'Lições';
  static String lessonsOf(int done, int total) => '$done de $total';
  static String weekGain(int gain) => '+$gain na semana';
  static const variationsSeenPill = 'variações vistas';
  static const lastWeeks = 'Últimas 5 semanas';
  static String activeDays(int count) => count == 1 ? '1 dia' : '$count dias';
  static String calendarLabel(int active, int total) =>
      'Calendário de atividade: $active dos últimos $total dias com atividade';
  static const games = 'Partidas';
  static String gamesPlayed(int count) => count == 1 ? '1 partida' : '$count partidas';
  static String gamesLine(int wins, int draws, int losses) =>
      '$wins ${wins == 1 ? 'vitória' : 'vitórias'} · $draws ${draws == 1 ? 'empate' : 'empates'} · $losses ${losses == 1 ? 'derrota' : 'derrotas'}';
  static const emptyProgressPip = 'Ainda não tem nada por aqui, e o primeiro lance é sempre o mais fácil.';
  static const firstLesson = 'Fazer a primeira lição';
  static const account = 'Conta';
  static const signOut = 'Sair';
  static String signOutPending(int count) => count == 1
      ? '1 atividade ainda não foi enviada. Sair agora apaga essa atividade deste aparelho.'
      : '$count atividades ainda não foram enviadas. Sair agora apaga essas atividades deste aparelho.';
  static const stay = 'Ficar';
  static const signOutAnyway = 'Sair mesmo assim';
  static const noSnapshot = 'Ainda não deu para buscar o seu progresso.';
}
