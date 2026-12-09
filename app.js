/* =========================================================
     1. ESTADO GLOBAL E BANCO OFFLINE (LOCALSTORAGE)
  ========================================================= */
  const STORAGE_KEY = 'prof_particular_db_v7';
  const DAYS_PT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const DAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const LEVEL_LABELS = {
    1: '1 - Inicial',
    2: '2 - Básico',
    3: '3 - Em Desenv.',
    4: '4 - Proficiente',
    5: '5 - Dominado'
  };

  let db = {
    settings: {
      profName: 'Instituto Educacional & Particular',
      pixKey: '41999998888',
      city: 'CURITIBA',
      billingTemplate: 'Olá {responsavel}! Segue o resumo das aulas de {aluno} ({periodo}).\nValor: R$ {valor}\n\nPix Copia e Cola:\n{pix}',
      googleClientId: '',
      driveFileId: ''
    },
    teachers: [],
    spaces: [],
    students: [],
    packages: [],
    schedules: [],
    lessons: [],
    regularClasses: [],
    classSessions: [],
    payments: [],
    contents: [],
    evaluations: []
  };

  let localFileHandle = null;
  let googleAccessToken = null;
  let autoSyncTimer = null;
  let pendingCloudSync = false;
  let selectedBiContentIds = new Set();
  let activeLessonContentIds = new Set();
  let activeClassStudentIds = new Set();
  let activeClassSessionContentIds = new Set();
  let tempTeacherAvailability = [];
  let tempSpaceAvailability = [];

  let calendarViewMode = 'MONTH';
  let calendarSelectedDate = '';

  function todayISO() {
    const d = new Date();
    const off = d.getTimezoneOffset();
    const local = new Date(d.getTime() - off * 60000);
    return local.toISOString().split('T')[0];
  }

  function addDaysISO(baseISO, days) {
    const d = new Date(baseISO + 'T12:00:00');
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
  }

  function addMonthsISO(baseISO, months) {
    const d = new Date(baseISO + 'T12:00:00');
    const targetMonth = d.getMonth() + months;
    d.setDate(1);
    d.setMonth(targetMonth);
    return d.toISOString().split('T')[0];
  }

  function normalizeText(str) {
    return (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function timeToMinutes(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return 0;
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  function initDB() {
    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('prof_particular_db_v6');
    if (saved) {
      try {
        db = JSON.parse(saved);
        if (!db.teachers) db.teachers = [];
        if (!db.spaces) db.spaces = [];
        if (!db.packages) db.packages = [];
        if (!db.contents) db.contents = [];
        if (!db.evaluations) db.evaluations = [];
        if (!db.regularClasses) db.regularClasses = [];
        if (!db.classSessions) db.classSessions = [];
      } catch (e) { console.error(e); }
    } else {
      seedDemoData();
    }
    ensureDefaultTeachersAndSpaces();
    syncAllAdhocPayments();
    const today = todayISO();
    calendarSelectedDate = today;
    document.getElementById('todayDatePicker').value = today;
    document.getElementById('repStartDate').value = addDaysISO(today, -30);
    document.getElementById('repEndDate').value = today;
    loadSettingsUI();
    renderAll();
  }

  function ensureDefaultTeachersAndSpaces() {
    if (db.teachers.length === 0) {
      db.teachers.push({
        id: 't1',
        name: db.settings.profName || 'Prof. Titular',
        subjects: 'Matemática, Física, Geral',
        hourlyRate: 70,
        phone: db.settings.pixKey || '',
        status: 'ACTIVE',
        availability: [
          { dayOfWeek: 1, start: '08:00', end: '19:00' },
          { dayOfWeek: 2, start: '08:00', end: '19:00' },
          { dayOfWeek: 3, start: '08:00', end: '19:00' },
          { dayOfWeek: 4, start: '08:00', end: '19:00' },
          { dayOfWeek: 5, start: '08:00', end: '18:00' }
        ]
      });
    }
    if (db.spaces.length === 0) {
      db.spaces.push({
        id: 'sp1',
        name: 'Sala 01 (Presencial)',
        type: 'PRESENCIAL',
        capacity: 6,
        availability: [
          { dayOfWeek: 1, start: '08:00', end: '20:00' },
          { dayOfWeek: 2, start: '08:00', end: '20:00' },
          { dayOfWeek: 3, start: '08:00', end: '20:00' },
          { dayOfWeek: 4, start: '08:00', end: '20:00' },
          { dayOfWeek: 5, start: '08:00', end: '20:00' }
        ]
      });
      db.spaces.push({
        id: 'sp2',
        name: 'Sala Virtual (Google Meet)',
        type: 'ONLINE',
        capacity: 15,
        availability: [
          { dayOfWeek: 1, start: '07:00', end: '22:00' },
          { dayOfWeek: 2, start: '07:00', end: '22:00' },
          { dayOfWeek: 3, start: '07:00', end: '22:00' },
          { dayOfWeek: 4, start: '07:00', end: '22:00' },
          { dayOfWeek: 5, start: '07:00', end: '22:00' },
          { dayOfWeek: 6, start: '08:00', end: '14:00' }
        ]
      });
    }
  }

  function seedDemoData() {
    const today = todayISO();
    const dow = new Date(today + 'T12:00:00').getDay();

    db.teachers = [
      {
        id: 't1',
        name: 'Prof. Ricardo Mendes',
        subjects: 'Matemática, Física',
        hourlyRate: 75,
        phone: '41999998888',
        status: 'ACTIVE',
        availability: [
          { dayOfWeek: 1, start: '08:00', end: '19:00' },
          { dayOfWeek: 2, start: '13:00', end: '19:00' },
          { dayOfWeek: 3, start: '08:00', end: '19:00' },
          { dayOfWeek: 4, start: '13:00', end: '19:00' },
          { dayOfWeek: 5, start: '08:00', end: '17:00' }
        ]
      },
      {
        id: 't2',
        name: 'Profa. Helena Costa',
        subjects: 'Inglês, Redação',
        hourlyRate: 70,
        phone: '41988887777',
        status: 'ACTIVE',
        availability: [
          { dayOfWeek: 1, start: '14:00', end: '20:00' },
          { dayOfWeek: 3, start: '14:00', end: '20:00' },
          { dayOfWeek: 5, start: '09:00', end: '18:00' }
        ]
      }
    ];

    db.spaces = [
      {
        id: 'sp1',
        name: 'Sala 01 — Exatas',
        type: 'PRESENCIAL',
        capacity: 6,
        availability: [
          { dayOfWeek: 1, start: '08:00', end: '20:00' },
          { dayOfWeek: 2, start: '08:00', end: '20:00' },
          { dayOfWeek: 3, start: '08:00', end: '20:00' },
          { dayOfWeek: 4, start: '08:00', end: '20:00' },
          { dayOfWeek: 5, start: '08:00', end: '19:00' }
        ]
      },
      {
        id: 'sp2',
        name: 'Sala Virtual (Google Meet)',
        type: 'ONLINE',
        capacity: 12,
        availability: [
          { dayOfWeek: 1, start: '08:00', end: '21:00' },
          { dayOfWeek: 2, start: '08:00', end: '21:00' },
          { dayOfWeek: 3, start: '08:00', end: '21:00' },
          { dayOfWeek: 4, start: '08:00', end: '21:00' },
          { dayOfWeek: 5, start: '08:00', end: '21:00' }
        ]
      }
    ];

    db.students = [
      { id: 's1', name: 'Lucas Oliveira', guardian: 'Mariana Oliveira', phone: '41991112222', subjects: 'Matemática', grade: '8º Ano', defaultTeacherId: 't1', defaultSpaceId: 'sp2', billingType: 'PACKAGE', scheduleMode: 'FIXED', price: 640, packageSize: 8 },
      { id: 's2', name: 'Pedro Santos', guardian: 'Camila Santos', phone: '41995556666', subjects: 'Inglês', grade: '6º Ano', defaultTeacherId: 't2', defaultSpaceId: 'sp2', billingType: 'PACKAGE', scheduleMode: 'SCHEDULED', price: 400, packageSize: 5 },
      { id: 's3', name: 'Sofia Almeida', guardian: 'Fernando Almeida', phone: '41993334444', subjects: 'Física', grade: '2º Ano EM', defaultTeacherId: 't1', defaultSpaceId: 'sp1', billingType: 'PER_LESSON', scheduleMode: 'ADHOC', price: 100, packageSize: 0 }
    ];

    db.contents = [
      { id: 'c1', subject: 'Matemática', topic: 'Frações e MMC', skill: 'Operar com frações algébricas e calcular mínimo múltiplo comum em problemas.' },
      { id: 'c2', subject: 'Matemática', topic: 'Equações 1º Grau', skill: 'Modelar e resolver equações lineares com uma incógnita.' },
      { id: 'c3', subject: 'Matemática', topic: 'Geometria Plana', skill: 'Calcular área e perímetro de triângulos, quadriláteros e círculos.' },
      { id: 'c4', subject: 'Matemática', topic: 'Porcentagem e Juros', skill: 'Aplicar acréscimos, descontos sucessivos e juros simples.' },
      { id: 'c5', subject: 'Matemática', topic: 'Interpretação Gráfica', skill: 'Ler e extrair dados de tabelas e gráficos no plano cartesiano.' },
      { id: 'c6', subject: 'Inglês', topic: 'Simple Past', skill: 'Empregar verbos regulares e irregulares no passado simples.' },
      { id: 'c7', subject: 'Inglês', topic: 'Reading Comprehension', skill: 'Identificar ideia principal e vocabulário-chave em textos curtos.' },
      { id: 'c8', subject: 'Física', topic: 'Cinemática (MRU/MRUV)', skill: 'Aplicar funções horárias da posição e velocidade.' }
    ];

    db.evaluations = [
      { studentId: 's1', contentId: 'c1', level: 4, updatedAt: today },
      { studentId: 's1', contentId: 'c2', level: 5, updatedAt: today },
      { studentId: 's1', contentId: 'c3', level: 2, updatedAt: today },
      { studentId: 's1', contentId: 'c4', level: 3, updatedAt: today },
      { studentId: 's1', contentId: 'c5', level: 4, updatedAt: today },
      { studentId: 's2', contentId: 'c6', level: 4, updatedAt: today },
      { studentId: 's2', contentId: 'c7', level: 3, updatedAt: today },
      { studentId: 's3', contentId: 'c8', level: 4, updatedAt: today }
    ];

    db.packages = [
      { id: 'pkg1', studentId: 's1', cycleNumber: 1, billingType: 'PACKAGE', scheduleMode: 'FIXED', startDate: addDaysISO(today, -14), totalLessons: 8, price: 640, paid: true },
      { id: 'pkg2', studentId: 's2', cycleNumber: 1, billingType: 'PACKAGE', scheduleMode: 'SCHEDULED', startDate: addDaysISO(today, -10), totalLessons: 5, price: 400, paid: true },
      { id: 'pkg3', studentId: 's3', cycleNumber: 1, billingType: 'PER_LESSON', scheduleMode: 'ADHOC', startDate: addDaysISO(today, -15), totalLessons: 0, price: 100, paid: false }
    ];

    db.schedules = [
      { id: 'sch1', studentId: 's1', teacherId: 't1', spaceId: 'sp2', dayOfWeek: dow, time: '14:00' }
    ];

    db.regularClasses = [
      {
        id: 'rc1',
        name: 'Turma Regular — Exatas & Revisão ENEM',
        subject: 'Matemática',
        teacherId: 't1',
        collabTeacherId: '',
        collabPayType: 'FIXED',
        collabPayValue: 0,
        spaceId: 'sp1',
        dayOfWeek: dow,
        time: '17:00',
        startDate: addDaysISO(today, -21),
        status: 'ACTIVE',
        studentIds: ['s1', 's3']
      }
    ];

    db.classSessions = [
      {
        id: 'cs1',
        classId: 'rc1',
        teacherId: 't1',
        collabTeacherId: '',
        collabPayType: 'FIXED',
        collabPayValue: 0,
        spaceId: 'sp1',
        date: addDaysISO(today, -7),
        time: '17:00',
        status: 'COMPLETED',
        contentIds: ['c4', 'c5'],
        content: 'Resolução comentada de questões de gráficos e porcentagem',
        presentStudentIds: ['s1', 's3']
      }
    ];

    db.lessons = [
      { id: 'l1', studentId: 's1', teacherId: 't1', collabTeacherId: '', collabPayType: 'PERCENT', collabPayValue: 0, spaceId: 'sp2', scheduleId: 'sch1', packageId: 'pkg1', bookingType: 'FIXED', date: addDaysISO(today, -7), time: '14:00', status: 'COMPLETED', contentIds: ['c1', 'c2'], content: 'Resolução de lista de fixação', notes: 'Ótimo desempenho.', price: 0, paid: true },
      { id: 'l2', studentId: 's2', teacherId: 't2', collabTeacherId: '', collabPayType: 'PERCENT', collabPayValue: 0, spaceId: 'sp2', scheduleId: null, packageId: 'pkg2', bookingType: 'SCHEDULED', date: addDaysISO(today, -5), time: '15:00', status: 'COMPLETED', contentIds: ['c6'], content: 'Diálogos no passado', notes: 'Revisar pronúncia.', price: 0, paid: true },
      { id: 'l3', studentId: 's2', teacherId: 't2', collabTeacherId: '', collabPayType: 'PERCENT', collabPayValue: 0, spaceId: 'sp2', scheduleId: null, packageId: 'pkg2', bookingType: 'SCHEDULED', date: today, time: '16:00', status: 'SCHEDULED', contentIds: ['c7'], content: '', notes: '', price: 0, paid: true },
      { id: 'l4', studentId: 's3', teacherId: 't1', collabTeacherId: 't2', collabPayType: 'PERCENT', collabPayValue: 40, spaceId: 'sp1', scheduleId: null, packageId: null, bookingType: 'ADHOC', date: addDaysISO(today, -2), time: '18:00', status: 'COMPLETED', contentIds: ['c8'], content: 'Aula interdisciplinar Física + Interpretação em Inglês', notes: 'Aula colaborativa produtiva.', price: 100, paid: true },
      { id: 'l5', studentId: 's3', teacherId: 't1', collabTeacherId: '', collabPayType: 'PERCENT', collabPayValue: 0, spaceId: 'sp1', scheduleId: null, packageId: null, bookingType: 'ADHOC', date: today, time: '18:30', status: 'SCHEDULED', contentIds: [], content: 'Revisão de Dinâmica', notes: '', price: 100, paid: false }
    ];

    db.payments = [
      { id: 'p1', studentId: 's1', packageId: 'pkg1', amount: 640, date: addDaysISO(today, -14), period: 'Pacote #1 (8 Aulas - Fixo)' },
      { id: 'p2', studentId: 's2', packageId: 'pkg2', amount: 400, date: addDaysISO(today, -10), period: 'Pacote #1 (5 Aulas - Agendado)' }
    ];

    syncAllAdhocPayments();
    saveDB(false);
  }

  /* =========================================================
     CÁLCULO DE REMUNERAÇÃO COLABORADOR (% OU FIXO)
  ========================================================= */
  function calculateCollaboratorPay(item) {
    if (!item || !item.collabTeacherId) return 0;
    const payType = item.collabPayType || 'PERCENT';
    const val = Number(item.collabPayValue || 0);
    if (val <= 0) return 0;

    if (payType === 'FIXED') {
      return val;
    }

    // Percentual sobre o valor da aula avulsa / base
    let baseLessonPrice = Number(item.price || 0);
    if (baseLessonPrice <= 0 && item.studentId) {
      const stu = getStudent(item.studentId);
      const pkg = getActivePackage(item.studentId);
      if (pkg && pkg.billingType === 'PACKAGE' && Number(pkg.totalLessons) > 0) {
        baseLessonPrice = Number(pkg.price || 0) / Number(pkg.totalLessons);
      } else {
        baseLessonPrice = Number(stu.price || 0);
      }
    }
    if (baseLessonPrice <= 0) {
      baseLessonPrice = Number(getTeacher(item.teacherId)?.hourlyRate || 0);
    }
    return (baseLessonPrice * val) / 100;
  }

  function formatCollabRuleText(item) {
    if (!item || !item.collabTeacherId) return '';
    const cTch = getTeacher(item.collabTeacherId);
    const payAmt = calculateCollaboratorPay(item);
    if (item.collabPayType === 'FIXED') {
      return `🤝 ${cTch.name} (Fixo: ${fmtBRL(payAmt)})`;
    }
    return `🤝 ${cTch.name} (${Number(item.collabPayValue || 0)}% = ${fmtBRL(payAmt)})`;
  }

  function toggleCollabBox(prefix) {
    const chk = document.getElementById(prefix + 'HasCollab');
    const fields = document.getElementById(prefix + 'CollabFields');
    if (fields) fields.style.display = chk && chk.checked ? 'block' : 'none';
    updateCollabPreview(prefix);
  }

  function updateCollabPreview(prefix) {
    const previewEl = document.getElementById(prefix + 'CollabCalcPreview');
    if (!previewEl) return;
    const hasCollab = document.getElementById(prefix + 'HasCollab')?.checked;
    if (!hasCollab) { previewEl.textContent = ''; return; }

    const payType = document.getElementById(prefix + 'CollabPayType')?.value || 'PERCENT';
    const val = Number(document.getElementById(prefix + 'CollabPayValue')?.value || 0);
    let basePrice = 0;

    if (prefix === 'editLesson') {
      basePrice = Number(document.getElementById('editLessonPrice')?.value || 0);
      if (basePrice <= 0) {
        const stuId = document.getElementById('editLessonStudentId')?.value;
        basePrice = Number(getStudent(stuId)?.price || 0);
      }
    } else if (prefix === 'av') {
      basePrice = Number(document.getElementById('avPrice')?.value || 0);
    } else if (prefix === 'cs') {
      const tchId = document.getElementById('csTeacherId')?.value;
      basePrice = Number(getTeacher(tchId)?.hourlyRate || 0);
    }

    const totalCollab = payType === 'FIXED' ? val : (basePrice * val) / 100;
    previewEl.textContent = payType === 'FIXED'
      ? `💰 Repasse Colaborador: ${fmtBRL(totalCollab)} (valor fixo da aula)`
      : `💰 Repasse Colaborador: ${val}% sobre ${fmtBRL(basePrice)} = ${fmtBRL(totalCollab)}`;
  }

  /* =========================================================
     SINCRONIZAÇÃO AUTOMÁTICA: AULAS AVULSAS PAGAS -> FINANCEIRO
  ========================================================= */
  function syncSingleLessonPayment(lesson) {
    if (!lesson) return;
    const isAdhocBillable = !lesson.packageId || lesson.bookingType === 'ADHOC';
    const existingIdx = db.payments.findIndex(p => p.lessonId === lesson.id);

    if (isAdhocBillable && lesson.paid && Number(lesson.price) > 0 && lesson.status !== 'CANCELED') {
      const periodDesc = `Aula Avulsa (${fmtDateBR(lesson.date)} às ${lesson.time})`;
      if (existingIdx >= 0) {
        db.payments[existingIdx].studentId = lesson.studentId;
        db.payments[existingIdx].amount = Number(lesson.price);
        db.payments[existingIdx].date = lesson.date;
        db.payments[existingIdx].period = periodDesc;
      } else {
        db.payments.push({
          id: 'p_les_' + lesson.id,
          studentId: lesson.studentId,
          lessonId: lesson.id,
          amount: Number(lesson.price),
          date: lesson.date,
          period: periodDesc
        });
      }
    } else if (existingIdx >= 0) {
      db.payments.splice(existingIdx, 1);
    }
  }

  function syncAllAdhocPayments() {
    db.lessons.forEach(l => syncSingleLessonPayment(l));
    const lessonIds = new Set(db.lessons.map(l => l.id));
    db.payments = db.payments.filter(p => !p.lessonId || lessonIds.has(p.lessonId));
  }

  function saveDB(triggerBackup = true) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    if (triggerBackup) scheduleAutoBackups();
  }

  /* =========================================================
     2. MOTOR DE BACKUP AUTOMÁTICO (LOCAL + GOOGLE DRIVE)
  ========================================================= */
  function updateSyncBadge(text, stateClass = '') {
    const el = document.getElementById('syncStatus');
    el.textContent = text;
    el.className = 'sync-pill ' + stateClass;
  }

  function scheduleAutoBackups() {
    updateSyncBadge('⏳ Salvando...', 'pending');
    clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(async () => {
      if (localFileHandle) {
        try {
          const writable = await localFileHandle.createWritable();
          await writable.write(JSON.stringify(db, null, 2));
          await writable.close();
          updateSyncBadge('📁 Arquivo Sincronizado', 'ok');
        } catch (err) { console.warn(err); }
      }
      if (googleAccessToken) {
        if (navigator.onLine) await syncToGoogleDrive(false);
        else { pendingCloudSync = true; updateSyncBadge('📴 Offline (Fila Drive)', 'pending'); }
      } else if (!localFileHandle) {
        updateSyncBadge('💾 Salvo Localmente', 'ok');
      }
    }, 3000);
  }

  window.addEventListener('online', () => {
    if (pendingCloudSync && googleAccessToken) syncToGoogleDrive(false);
  });

  async function linkLocalAutoBackupFile() {
    if (!window.showSaveFilePicker) return alert('Use "Baixar Backup" ou conecte ao Google Drive neste navegador.');
    try {
      localFileHandle = await window.showSaveFilePicker({
        suggestedName: 'professor_particular_backup.json',
        types: [{ description: 'Arquivo JSON', accept: { 'application/json': ['.json'] } }]
      });
      document.getElementById('localFileStatus').textContent = '✅ Vinculado: ' + localFileHandle.name;
      scheduleAutoBackups();
    } catch (e) {}
  }

  function connectGoogleDrive() {
    const clientId = document.getElementById('cfgGoogleClientId').value.trim();
    if (!clientId) return alert('Cole primeiro o Google OAuth Client ID.');
    db.settings.googleClientId = clientId;
    saveDB(false);
    if (!window.google || !google.accounts) return alert('Biblioteca Google indisponível offline.');
    const tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: async (resp) => {
        if (resp.access_token) {
          googleAccessToken = resp.access_token;
          document.getElementById('driveStatusText').textContent = '✅ Conectado ao Google Drive!';
          await syncToGoogleDrive(true);
        }
      }
    });
    tokenClient.requestAccessToken({ prompt: 'consent' });
  }

  async function syncToGoogleDrive(manual = false) {
    if (!googleAccessToken) { if (manual) alert('Conecte ao Google Drive primeiro.'); return; }
    updateSyncBadge('☁️ Enviando Drive...', 'pending');
    try {
      const fileName = 'professor_particular_backup.json';
      let fileId = db.settings.driveFileId;
      if (!fileId) {
        const sRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=name='${fileName}' and trashed=false&fields=files(id)`, {
          headers: { Authorization: 'Bearer ' + googleAccessToken }
        });
        const sData = await sRes.json();
        if (sData.files && sData.files.length > 0) fileId = sData.files[0].id;
      }
      const metadata = { name: fileName, mimeType: 'application/json' };
      const boundary = '-------314159265358979323846';
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(db, null, 2)}\r\n--${boundary}--`;
      const res = await fetch(fileId ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart` : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: fileId ? 'PATCH' : 'POST',
        headers: { Authorization: 'Bearer ' + googleAccessToken, 'Content-Type': `multipart/related; boundary="${boundary}"` },
        body
      });
      const data = await res.json();
      if (data.id) {
        db.settings.driveFileId = data.id;
        saveDB(false);
        pendingCloudSync = false;
        const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        updateSyncBadge(`☁️ Drive OK (${hora})`, 'ok');
        document.getElementById('driveStatusText').textContent = `✅ Último backup às ${hora}`;
      }
    } catch (e) { updateSyncBadge('⚠️ Erro Drive', 'pending'); }
  }

  async function restoreFromGoogleDrive() {
    if (!googleAccessToken) return alert('Conecte ao Google Drive primeiro.');
    try {
      const sRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=name='professor_particular_backup.json' and trashed=false&fields=files(id)`, {
        headers: { Authorization: 'Bearer ' + googleAccessToken }
      });
      const sData = await sRes.json();
      if (!sData.files || sData.files.length === 0) return alert('Backup não encontrado no Drive.');
      const fRes = await fetch(`https://www.googleapis.com/drive/v3/files/${sData.files[0].id}?alt=media`, {
        headers: { Authorization: 'Bearer ' + googleAccessToken }
      });
      const restored = await fRes.json();
      if (restored && restored.students) {
        db = restored;
        ensureDefaultTeachersAndSpaces();
        syncAllAdhocPayments();
        saveDB(false);
        loadSettingsUI();
        renderAll();
        alert('Dados restaurados com sucesso!');
      }
    } catch (e) { alert('Erro ao restaurar.'); }
  }

  function exportManualJson() {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `backup_escola_${todayISO()}.json`;
    a.click();
  }

  function importManualJson(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (parsed.students) {
          db = parsed;
          ensureDefaultTeachersAndSpaces();
          syncAllAdhocPayments();
          saveDB(true);
          loadSettingsUI();
          renderAll();
          alert('Backup restaurado!');
        }
      } catch (err) { alert('JSON inválido.'); }
    };
    reader.readAsText(file);
  }

  function resetDemoData() {
    if (confirm('Restaurar dados iniciais de exemplo?')) {
      localStorage.removeItem(STORAGE_KEY);
      seedDemoData();
      loadSettingsUI();
      renderAll();
    }
  }

  /* =========================================================
     3. AUXILIARES GERAIS, PROFESSORES, ESPAÇOS & NAVEGAÇÃO
  ========================================================= */
  function getTeacher(id) {
    return db.teachers.find(t => t.id === id) || db.teachers[0] || { id: '', name: 'Professor não def.', subjects: '', hourlyRate: 0, availability: [] };
  }

  function getSpace(id) {
    return db.spaces.find(s => s.id === id) || db.spaces[0] || { id: '', name: 'Sala não def.', type: 'PRESENCIAL', capacity: 1, availability: [] };
  }

  function getActivePackage(studentId) {
    const list = db.packages.filter(p => p.studentId === studentId);
    return list.length ? list[list.length - 1] : null;
  }

  function getPackageStats(pkg) {
    if (!pkg) return { completed: 0, scheduled: 0, remainingToSchedule: 0, isFinished: false };
    const pkgLessons = db.lessons.filter(l => l.packageId === pkg.id && l.status !== 'CANCELED' && l.status !== 'RESCHEDULED');
    const completed = pkgLessons.filter(l => l.status === 'COMPLETED').length;
    const scheduled = pkgLessons.filter(l => l.status === 'SCHEDULED').length;
    const total = Number(pkg.totalLessons) || 0;
    const remainingToSchedule = Math.max(0, total - completed - scheduled);
    const isFinished = pkg.billingType === 'PACKAGE' && total > 0 && completed >= total;
    return { completed, scheduled, remainingToSchedule, isFinished, pkgLessons };
  }

  function getStudent(id) {
    return db.students.find(s => s.id === id) || { name: 'Aluno Removido', guardian: '', phone: '', price: 0, billingType: 'PER_LESSON', scheduleMode: 'ADHOC' };
  }

  function getRegularClass(id) {
    return db.regularClasses.find(c => c.id === id) || { name: 'Turma Removida', subject: '', dayOfWeek: -1, time: '00:00', studentIds: [] };
  }

  function getContentById(id) {
    return db.contents.find(c => c.id === id);
  }

  function getLessonContentBadgesHTML(lesson) {
    const ids = lesson.contentIds || [];
    if (ids.length === 0) return '';
    return `<div style="margin-top:6px;">` + ids.map(cid => {
      const c = getContentById(cid);
      return c ? `<span class="tag-pill" title="${c.skill}">📌 ${c.topic}</span>` : '';
    }).join('') + `</div>`;
  }

  function getLessonFullContentText(lesson) {
    const names = (lesson.contentIds || []).map(cid => {
      const c = getContentById(cid);
      return c ? `${c.topic} (${c.skill})` : '';
    }).filter(Boolean);
    if (lesson.content) names.push(lesson.content);
    return names.join(' | ');
  }

  function fmtBRL(v) { return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function fmtDateBR(iso) { return iso ? iso.split('-').reverse().join('/') : ''; }

  function buildTeacherOptionsHTML(selectedId = '') {
    return db.teachers.map(t => `<option value="${t.id}" ${t.id === selectedId ? 'selected' : ''}>${t.name} (${t.subjects})</option>`).join('');
  }

  function buildSpaceOptionsHTML(selectedId = '') {
    return db.spaces.map(s => `<option value="${s.id}" ${s.id === selectedId ? 'selected' : ''}>${s.name}</option>`).join('');
  }

  function checkAvailabilitySlot(availList, dayOfWeek, timeStr) {
    if (!availList || availList.length === 0 || dayOfWeek < 0 || !timeStr) return true;
    const targetMin = timeToMinutes(timeStr);
    return availList.some(slot =>
      Number(slot.dayOfWeek) === Number(dayOfWeek) &&
      targetMin >= timeToMinutes(slot.start) &&
      targetMin < timeToMinutes(slot.end)
    );
  }

  function evaluateResourceWarnings(dayOfWeek, timeStr, teacherId, spaceId, dateISO = null, ignoreId = null, collabTeacherId = '') {
    const warnings = [];
    const tch = getTeacher(teacherId);
    const spc = getSpace(spaceId);

    if (tch && !checkAvailabilitySlot(tch.availability, dayOfWeek, timeStr)) {
      warnings.push(`⚠️ ${tch.name} não possui disponibilidade cadastrada para ${DAYS_PT[dayOfWeek]} às ${timeStr}.`);
    }
    if (collabTeacherId) {
      if (collabTeacherId === teacherId) {
        warnings.push(`⚠️ O professor colaborador deve ser diferente do professor titular.`);
      } else {
        const cTch = getTeacher(collabTeacherId);
        if (cTch && !checkAvailabilitySlot(cTch.availability, dayOfWeek, timeStr)) {
          warnings.push(`⚠️ Colaborador ${cTch.name} não possui disponibilidade para ${DAYS_PT[dayOfWeek]} às ${timeStr}.`);
        }
      }
    }
    if (spc && !checkAvailabilitySlot(spc.availability, dayOfWeek, timeStr)) {
      warnings.push(`⚠️ ${spc.name} está fora do horário de disponibilidade em ${DAYS_PT[dayOfWeek]} às ${timeStr}.`);
    }
    if (dateISO && timeStr) {
      const events = getEventsForDate(dateISO).filter(ev => ev.id !== ignoreId && ev.status !== 'CANCELED' && ev.status !== 'RESCHEDULED');
      const tchBusy = events.find(ev => {
        const mainT = ev.teacherId || getStudent(ev.studentId)?.defaultTeacherId;
        return (mainT === teacherId || ev.collabTeacherId === teacherId) && ev.time === timeStr;
      });
      if (tchBusy) warnings.push(`🚨 Conflito de agenda: ${tch.name} já possui aula às ${timeStr} neste dia.`);
      if (collabTeacherId) {
        const cTchBusy = events.find(ev => {
          const mainT = ev.teacherId || getStudent(ev.studentId)?.defaultTeacherId;
          return (mainT === collabTeacherId || ev.collabTeacherId === collabTeacherId) && ev.time === timeStr;
        });
        if (cTchBusy) warnings.push(`🚨 Conflito de agenda: Colaborador ${getTeacher(collabTeacherId).name} já possui aula às ${timeStr}.`);
      }
      const spcConflict = events.find(ev => (ev.spaceId || getStudent(ev.studentId)?.defaultSpaceId) === spaceId && ev.time === timeStr);
      if (spcConflict) warnings.push(`🚨 Conflito de sala: ${spc.name} já está ocupado às ${timeStr} neste dia.`);
    }
    return warnings;
  }

  function switchTab(tabId, btnEl) {
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    document.getElementById('tab-' + tabId).classList.add('active');
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    renderAll();
  }

  function closeModal(id) { document.getElementById(id).classList.remove('open'); }

  function renderAll() {
    populateGlobalFilters();
    renderHoje();
    renderAgenda();
    renderTurmas();
    renderRecursos();
    renderAlunos();
    renderConteudos();
    renderFinanceiro();
    onReportTypeChange();
  }

  function populateGlobalFilters() {
    const todayTch = document.getElementById('todayTeacherFilter');
    const prevTch = todayTch.value;
    todayTch.innerHTML = `<option value="ALL">Todos Profs.</option>` + db.teachers.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
    if (prevTch && (prevTch === 'ALL' || db.teachers.some(t => t.id === prevTch))) todayTch.value = prevTch;

    const histSel = document.getElementById('histStudentFilter');
    const prevHist = histSel.value;
    histSel.innerHTML = `<option value="ALL">Todos os Alunos</option>` + db.students.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    if (prevHist) histSel.value = prevHist;
  }

  /* =========================================================
     4. EQUIPE & ESPAÇOS (PROFESSORES, SALAS & DISPONIBILIDADE)
  ========================================================= */
  function switchResourceSubTab(pane, btnEl) {
    document.getElementById('resPaneProf').style.display = pane === 'PROF' ? 'block' : 'none';
    document.getElementById('resPaneSpace').style.display = pane === 'SPACE' ? 'block' : 'none';
    document.querySelectorAll('#tab-recursos .sub-tab-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
  }

  function formatAvailabilityChipsHTML(availList) {
    if (!availList || availList.length === 0) return `<span style="font-size:0.75rem; color:var(--on-surface-variant);">Sem horários cadastrados</span>`;
    const sorted = [...availList].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start));
    return sorted.map(a => `<span class="avail-chip">${DAYS_SHORT[a.dayOfWeek]} ${a.start}-${a.end}</span>`).join('');
  }

  function calcWeeklyAvailableHours(availList) {
    if (!availList || availList.length === 0) return 0;
    return availList.reduce((acc, slot) => {
      const diff = Math.max(0, timeToMinutes(slot.end) - timeToMinutes(slot.start));
      return acc + diff / 60;
    }, 0);
  }

  function renderRecursos() {
    const tchEl = document.getElementById('teachersList');
    tchEl.innerHTML = db.teachers.length === 0
      ? `<div class="card">Nenhum professor cadastrado.</div>`
      : db.teachers.map(t => {
          const wkHrs = calcWeeklyAvailableHours(t.availability);
          return `
            <div class="card">
              <div class="card-header">
                <div>
                  <div style="display:flex; align-items:center; gap:6px;">
                    <span class="badge badge-teal">👨‍🏫 ${t.subjects || 'Geral'}</span>
                    <span class="badge ${t.status === 'ACTIVE' ? 'badge-completed' : 'badge-canceled'}">${t.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}</span>
                  </div>
                  <div class="card-title" style="margin-top:4px;">${t.name}</div>
                  <div class="card-sub">💰 Hora-aula Titular: <b>${fmtBRL(t.hourlyRate)}</b> • 🕒 Disponibilidade: <b>${wkHrs.toFixed(1)}h/sem</b></div>
                </div>
              </div>
              <div style="margin-top:6px;">${formatAvailabilityChipsHTML(t.availability)}</div>
              <div class="btn-group">
                <button class="btn btn-teal-tonal btn-sm" onclick="openTeacherModal('${t.id}')">✏️ Editar / Disponibilidade</button>
                ${db.teachers.length > 1 ? `<button class="btn btn-danger btn-sm" onclick="deleteTeacher('${t.id}')">🗑️</button>` : ''}
              </div>
            </div>
          `;
        }).join('');

    const spcEl = document.getElementById('spacesList');
    const typeLabel = { PRESENCIAL: '🏢 Presencial', ONLINE: '💻 Virtual', DOMICILIO: '🏠 Externo' };
    spcEl.innerHTML = db.spaces.length === 0
      ? `<div class="card">Nenhum espaço cadastrado.</div>`
      : db.spaces.map(s => {
          const wkHrs = calcWeeklyAvailableHours(s.availability);
          return `
            <div class="card">
              <div class="card-header">
                <div>
                  <div style="display:flex; align-items:center; gap:6px;">
                    <span class="badge badge-scheduled">${typeLabel[s.type] || s.type}</span>
                    <span class="badge badge-teal">Capacidade: ${s.capacity || 1} aluno(s)</span>
                  </div>
                  <div class="card-title" style="margin-top:4px;">${s.name}</div>
                  <div class="card-sub">🕒 Disponibilidade semanal: <b>${wkHrs.toFixed(1)}h/sem</b></div>
                </div>
              </div>
              <div style="margin-top:6px;">${formatAvailabilityChipsHTML(s.availability)}</div>
              <div class="btn-group">
                <button class="btn btn-teal-tonal btn-sm" onclick="openSpaceModal('${s.id}')">✏️ Editar / Disponibilidade</button>
                ${db.spaces.length > 1 ? `<button class="btn btn-danger btn-sm" onclick="deleteSpace('${s.id}')">🗑️</button>` : ''}
              </div>
            </div>
          `;
        }).join('');
  }

  function addTempAvailability(kind) {
    if (kind === 'TEACHER') {
      const dayOfWeek = Number(document.getElementById('tchAvailDay').value);
      const start = document.getElementById('tchAvailStart').value;
      const end = document.getElementById('tchAvailEnd').value;
      if (!start || !end || end <= start) return alert('Horário final deve ser maior que o inicial.');
      tempTeacherAvailability.push({ dayOfWeek, start, end });
      renderTempAvailabilityList('TEACHER');
    } else {
      const dayOfWeek = Number(document.getElementById('spcAvailDay').value);
      const start = document.getElementById('spcAvailStart').value;
      const end = document.getElementById('spcAvailEnd').value;
      if (!start || !end || end <= start) return alert('Horário final deve ser maior que o inicial.');
      tempSpaceAvailability.push({ dayOfWeek, start, end });
      renderTempAvailabilityList('SPACE');
    }
  }

  function removeTempAvailability(kind, idx) {
    if (kind === 'TEACHER') {
      tempTeacherAvailability.splice(idx, 1);
      renderTempAvailabilityList('TEACHER');
    } else {
      tempSpaceAvailability.splice(idx, 1);
      renderTempAvailabilityList('SPACE');
    }
  }

  function renderTempAvailabilityList(kind) {
    const list = kind === 'TEACHER' ? tempTeacherAvailability : tempSpaceAvailability;
    const el = document.getElementById(kind === 'TEACHER' ? 'tchAvailList' : 'spcAvailList');
    if (list.length === 0) {
      el.innerHTML = `<div style="font-size:0.76rem; color:var(--on-surface-variant);">Nenhuma faixa adicionada.</div>`;
      return;
    }
    el.innerHTML = list.map((a, idx) => `
      <span class="avail-chip" style="padding:4px 8px;">
        ${DAYS_PT[a.dayOfWeek]} ${a.start}–${a.end}
        <button type="button" onclick="removeTempAvailability('${kind}', ${idx})" style="border:none; background:none; color:var(--danger); font-weight:700; cursor:pointer; margin-left:4px;">×</button>
      </span>
    `).join('');
  }

  function openTeacherModal(id = null) {
    document.getElementById('tchId').value = id || '';
    if (id) {
      const t = getTeacher(id);
      document.getElementById('teacherModalTitle').textContent = 'Editar Professor';
      document.getElementById('tchName').value = t.name;
      document.getElementById('tchSubjects').value = t.subjects || '';
      document.getElementById('tchHourlyRate').value = Number(t.hourlyRate || 0);
      document.getElementById('tchPhone').value = t.phone || '';
      document.getElementById('tchStatus').value = t.status || 'ACTIVE';
      tempTeacherAvailability = JSON.parse(JSON.stringify(t.availability || []));
    } else {
      document.getElementById('teacherModalTitle').textContent = 'Novo Professor';
      document.getElementById('tchName').value = '';
      document.getElementById('tchSubjects').value = '';
      document.getElementById('tchHourlyRate').value = '70';
      document.getElementById('tchPhone').value = '';
      document.getElementById('tchStatus').value = 'ACTIVE';
      tempTeacherAvailability = [
        { dayOfWeek: 1, start: '08:00', end: '18:00' },
        { dayOfWeek: 3, start: '08:00', end: '18:00' },
        { dayOfWeek: 5, start: '08:00', end: '18:00' }
      ];
    }
    renderTempAvailabilityList('TEACHER');
    document.getElementById('teacherModal').classList.add('open');
  }

  function saveTeacher() {
    const id = document.getElementById('tchId').value;
    const name = document.getElementById('tchName').value.trim();
    if (!name) return alert('Informe o nome do professor.');
    const payload = {
      id: id || ('t_' + Date.now()),
      name,
      subjects: document.getElementById('tchSubjects').value.trim(),
      hourlyRate: Number(document.getElementById('tchHourlyRate').value || 0),
      phone: document.getElementById('tchPhone').value.replace(/\D/g, ''),
      status: document.getElementById('tchStatus').value,
      availability: tempTeacherAvailability
    };
    if (id) {
      const idx = db.teachers.findIndex(t => t.id === id);
      if (idx >= 0) db.teachers[idx] = payload;
    } else {
      db.teachers.push(payload);
    }
    saveDB(true);
    closeModal('teacherModal');
    renderAll();
  }

  function deleteTeacher(id) {
    if (confirm('Excluir este professor?')) {
      db.teachers = db.teachers.filter(t => t.id !== id);
      saveDB(true);
      renderAll();
    }
  }

  function openSpaceModal(id = null) {
    document.getElementById('spcId').value = id || '';
    if (id) {
      const s = getSpace(id);
      document.getElementById('spaceModalTitle').textContent = 'Editar Espaço / Sala';
      document.getElementById('spcName').value = s.name;
      document.getElementById('spcType').value = s.type || 'PRESENCIAL';
      document.getElementById('spcCapacity').value = Number(s.capacity || 6);
      tempSpaceAvailability = JSON.parse(JSON.stringify(s.availability || []));
    } else {
      document.getElementById('spaceModalTitle').textContent = 'Novo Espaço / Sala';
      document.getElementById('spcName').value = '';
      document.getElementById('spcType').value = 'PRESENCIAL';
      document.getElementById('spcCapacity').value = '6';
      tempSpaceAvailability = [
        { dayOfWeek: 1, start: '08:00', end: '20:00' },
        { dayOfWeek: 2, start: '08:00', end: '20:00' },
        { dayOfWeek: 3, start: '08:00', end: '20:00' },
        { dayOfWeek: 4, start: '08:00', end: '20:00' },
        { dayOfWeek: 5, start: '08:00', end: '20:00' }
      ];
    }
    renderTempAvailabilityList('SPACE');
    document.getElementById('spaceModal').classList.add('open');
  }

  function saveSpace() {
    const id = document.getElementById('spcId').value;
    const name = document.getElementById('spcName').value.trim();
    if (!name) return alert('Informe o nome do espaço/sala.');
    const payload = {
      id: id || ('sp_' + Date.now()),
      name,
      type: document.getElementById('spcType').value,
      capacity: Number(document.getElementById('spcCapacity').value || 1),
      availability: tempSpaceAvailability
    };
    if (id) {
      const idx = db.spaces.findIndex(s => s.id === id);
      if (idx >= 0) db.spaces[idx] = payload;
    } else {
      db.spaces.push(payload);
    }
    saveDB(true);
    closeModal('spaceModal');
    renderAll();
  }

  function deleteSpace(id) {
    if (confirm('Excluir este espaço?')) {
      db.spaces = db.spaces.filter(s => s.id !== id);
      saveDB(true);
      renderAll();
    }
  }

  /* =========================================================
     5. TURMAS REGULARES (CRIAÇÃO, COLABORAÇÃO, CHAMADA E HISTÓRICO)
  ========================================================= */
  function renderTurmas() {
    const q = normalizeText(document.getElementById('classSearchInput').value.trim());
    const statusFilter = document.getElementById('classStatusFilter').value;

    const filtered = db.regularClasses.filter(rc => {
      const matchStatus = statusFilter === 'ALL' || rc.status === statusFilter;
      const matchText = !q || normalizeText(`${rc.name} ${rc.subject}`).includes(q);
      return matchStatus && matchText;
    });

    const listEl = document.getElementById('regularClassesList');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="card" style="text-align:center; color:var(--on-surface-variant);">Nenhuma turma regular encontrada.</div>`;
    } else {
      listEl.innerHTML = filtered.map(rc => {
        const sessions = db.classSessions.filter(s => s.classId === rc.id && s.status === 'COMPLETED');
        const tch = getTeacher(rc.teacherId);
        const spc = getSpace(rc.spaceId);
        const schedText = Number(rc.dayOfWeek) >= 0 ? `${DAYS_PT[rc.dayOfWeek]} às ${rc.time}` : 'Horário flexível';
        const stuChips = (rc.studentIds || []).map(sid => `<span class="student-chip">👤 ${getStudent(sid).name}</span>`).join('');
        const collabTag = rc.collabTeacherId ? `<span class="badge badge-collab">${formatCollabRuleText(rc)}</span>` : '';

        return `
          <div class="card">
            <div class="card-header">
              <div>
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span class="badge badge-class">🏫 ${rc.subject}</span>
                  <span class="badge ${rc.status === 'ACTIVE' ? 'badge-completed' : 'badge-canceled'}">${rc.status === 'ACTIVE' ? 'Ativa' : 'Encerrada'}</span>
                  ${collabTag}
                </div>
                <div class="card-title" style="margin-top:4px;">${rc.name}</div>
                <div class="card-sub">👨‍🏫 ${tch.name} • 📍 ${spc.name}</div>
                <div class="card-sub">🗓️ ${schedText} • 📊 <b>${sessions.length}</b> aula(s) • <b>${(rc.studentIds || []).length}</b> aluno(s)</div>
              </div>
            </div>

            <div style="margin-top:6px;">
              ${stuChips || '<span style="font-size:0.78rem; color:var(--on-surface-variant);">Nenhum aluno matriculado nesta turma.</span>'}
            </div>

            <div class="btn-group">
              <button class="btn btn-purple btn-sm" onclick="openClassSessionModal('${rc.id}')">✅ Registrar Aula / Chamada</button>
              <button class="btn btn-purple-tonal btn-sm" onclick="openClassHistoryModal('${rc.id}')">📜 Histórico (${sessions.length})</button>
              <button class="btn btn-tonal btn-sm" onclick="openRegularClassModal('${rc.id}')">👥 Alunos / Editar</button>
              <button class="btn btn-danger btn-sm" onclick="deleteRegularClass('${rc.id}')">🗑️</button>
            </div>
          </div>
        `;
      }).join('');
    }

    const allHistEl = document.getElementById('allClassSessionsHistoryList');
    const sortedSessions = [...db.classSessions].sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
    if (sortedSessions.length === 0) {
      allHistEl.innerHTML = `<div class="card" style="font-size:0.84rem; color:var(--on-surface-variant);">Nenhuma aula de turma registrada ainda.</div>`;
    } else {
      allHistEl.innerHTML = sortedSessions.map(cs => {
        const rc = getRegularClass(cs.classId);
        const tch = getTeacher(cs.teacherId || rc.teacherId);
        const spc = getSpace(cs.spaceId || rc.spaceId);
        const totalEnrolled = (rc.studentIds || []).length;
        const presentCount = (cs.presentStudentIds || []).length;
        const encoded = encodeURIComponent(JSON.stringify(cs));
        const collabTag = cs.collabTeacherId ? `<span class="badge badge-collab" style="margin-left:4px;">${formatCollabRuleText(cs)}</span>` : '';
        return `
          <div class="card" style="padding:12px 14px;">
            <div class="card-header" style="margin-bottom:4px;">
              <div>
                <div style="font-size:0.75rem; font-weight:700; color:var(--purple);">🏫 ${rc.name} • 📅 ${fmtDateBR(cs.date)} (${cs.time})</div>
                <div class="card-sub">👨‍🏫 ${tch.name} • 📍 ${spc.name} • Presença: <b>${presentCount}/${totalEnrolled}</b></div>
              </div>
              <div style="text-align:right;">
                <span class="badge ${cs.status === 'COMPLETED' ? 'badge-completed' : (cs.status === 'CANCELED' ? 'badge-canceled' : 'badge-scheduled')}">
                  ${cs.status === 'COMPLETED' ? 'Dada' : (cs.status === 'CANCELED' ? 'Cancelada' : 'Agendada')}
                </span>
                ${collabTag}
              </div>
            </div>
            ${getLessonContentBadgesHTML(cs)}
            ${cs.content ? `<div class="card-sub" style="margin-top:4px;">📘 ${cs.content}</div>` : ''}
            <div class="btn-group" style="margin-top:8px;">
              <button class="btn btn-purple-tonal btn-sm" onclick="openClassSessionModal('${cs.classId}', '${encoded}')">✏️ Editar Chamada / Conteúdo</button>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  function checkClassAvailabilityWarning() {
    const dow = Number(document.getElementById('rcDayOfWeek').value);
    const time = document.getElementById('rcTime').value;
    const tchId = document.getElementById('rcTeacherId').value;
    const spcId = document.getElementById('rcSpaceId').value;
    const hasCollab = document.getElementById('rcHasCollab').checked;
    const collabTchId = hasCollab ? document.getElementById('rcCollabTeacherId').value : '';
    const box = document.getElementById('rcAvailWarningBox');
    const warns = evaluateResourceWarnings(dow, time, tchId, spcId, null, null, collabTchId);
    if (warns.length > 0) {
      box.style.display = 'block';
      box.innerHTML = warns.join('<br>');
    } else {
      box.style.display = 'none';
    }
  }

  function openRegularClassModal(classId = null) {
    document.getElementById('rcId').value = classId || '';
    document.getElementById('rcStudentSearchInput').value = '';
    if (classId) {
      const rc = getRegularClass(classId);
      document.getElementById('regularClassModalTitle').textContent = 'Editar Turma & Alunos';
      document.getElementById('rcName').value = rc.name;
      document.getElementById('rcSubject').value = rc.subject;
      document.getElementById('rcStatus').value = rc.status || 'ACTIVE';
      document.getElementById('rcTeacherId').innerHTML = buildTeacherOptionsHTML(rc.teacherId);
      document.getElementById('rcSpaceId').innerHTML = buildSpaceOptionsHTML(rc.spaceId);
      document.getElementById('rcHasCollab').checked = Boolean(rc.collabTeacherId);
      document.getElementById('rcCollabTeacherId').innerHTML = buildTeacherOptionsHTML(rc.collabTeacherId || (db.teachers[1]?.id || ''));
      document.getElementById('rcCollabPayType').value = rc.collabPayType || 'FIXED';
      document.getElementById('rcCollabPayValue').value = Number(rc.collabPayValue || 40);
      document.getElementById('rcDayOfWeek').value = String(rc.dayOfWeek ?? 1);
      document.getElementById('rcTime').value = rc.time || '15:00';
      document.getElementById('rcStartDate').value = rc.startDate || todayISO();
      activeClassStudentIds = new Set(rc.studentIds || []);
    } else {
      document.getElementById('regularClassModalTitle').textContent = 'Nova Turma Regular';
      document.getElementById('rcName').value = '';
      document.getElementById('rcSubject').value = '';
      document.getElementById('rcStatus').value = 'ACTIVE';
      document.getElementById('rcTeacherId').innerHTML = buildTeacherOptionsHTML();
      document.getElementById('rcSpaceId').innerHTML = buildSpaceOptionsHTML();
      document.getElementById('rcHasCollab').checked = false;
      document.getElementById('rcCollabTeacherId').innerHTML = buildTeacherOptionsHTML(db.teachers[1]?.id || '');
      document.getElementById('rcCollabPayType').value = 'FIXED';
      document.getElementById('rcCollabPayValue').value = '40';
      document.getElementById('rcDayOfWeek').value = '1';
      document.getElementById('rcTime').value = '15:00';
      document.getElementById('rcStartDate').value = todayISO();
      activeClassStudentIds = new Set();
    }
    toggleCollabBox('rc');
    renderClassStudentsSelector();
    checkClassAvailabilityWarning();
    document.getElementById('regularClassModal').classList.add('open');
  }

  function toggleClassStudentSelection(studentId, checked) {
    if (checked) activeClassStudentIds.add(studentId);
    else activeClassStudentIds.delete(studentId);
    document.getElementById('rcSelectedStudentsCount').textContent = activeClassStudentIds.size;
  }

  function renderClassStudentsSelector() {
    document.getElementById('rcSelectedStudentsCount').textContent = activeClassStudentIds.size;
    const box = document.getElementById('rcStudentsSelector');
    if (db.students.length === 0) {
      box.innerHTML = `<div style="font-size:0.78rem; color:var(--on-surface-variant); padding:6px;">Nenhum aluno cadastrado.</div>`;
      return;
    }
    const q = normalizeText(document.getElementById('rcStudentSearchInput').value.trim());
    const filtered = db.students
      .filter(s => activeClassStudentIds.has(s.id) || !q || normalizeText(`${s.name} ${s.grade} ${s.subjects}`).includes(q))
      .sort((a, b) => {
        const aSel = activeClassStudentIds.has(a.id) ? 0 : 1;
        const bSel = activeClassStudentIds.has(b.id) ? 0 : 1;
        if (aSel !== bSel) return aSel - bSel;
        return a.name.localeCompare(b.name);
      });

    box.innerHTML = filtered.map(s => {
      const checked = activeClassStudentIds.has(s.id);
      return `
        <label style="display:flex; align-items:center; gap:8px; padding:6px 4px; border-bottom:1px solid #edf1f7; cursor:pointer; font-size:0.82rem; margin:0; background:${checked ? '#f5f3ff' : 'transparent'};">
          <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleClassStudentSelection('${s.id}', this.checked)" />
          <span><b>${s.name}</b> <span style="color:var(--on-surface-variant);">(${s.grade || s.subjects})</span></span>
        </label>
      `;
    }).join('');
  }

  function saveRegularClass() {
    const id = document.getElementById('rcId').value;
    const name = document.getElementById('rcName').value.trim();
    const subject = document.getElementById('rcSubject').value.trim();
    if (!name || !subject) return alert('Informe o Nome da Turma e a Matéria.');

    const hasCollab = document.getElementById('rcHasCollab').checked;
    const payload = {
      id: id || ('rc_' + Date.now()),
      name,
      subject,
      status: document.getElementById('rcStatus').value,
      teacherId: document.getElementById('rcTeacherId').value,
      collabTeacherId: hasCollab ? document.getElementById('rcCollabTeacherId').value : '',
      collabPayType: document.getElementById('rcCollabPayType').value,
      collabPayValue: hasCollab ? Number(document.getElementById('rcCollabPayValue').value || 0) : 0,
      spaceId: document.getElementById('rcSpaceId').value,
      dayOfWeek: Number(document.getElementById('rcDayOfWeek').value),
      time: document.getElementById('rcTime').value || '15:00',
      startDate: document.getElementById('rcStartDate').value || todayISO(),
      studentIds: [...activeClassStudentIds]
    };

    if (id) {
      const idx = db.regularClasses.findIndex(c => c.id === id);
      if (idx >= 0) db.regularClasses[idx] = payload;
    } else {
      db.regularClasses.push(payload);
    }

    saveDB(true);
    closeModal('regularClassModal');
    renderAll();
  }

  function deleteRegularClass(classId) {
    if (confirm('Excluir esta turma regular e seu histórico de aulas?')) {
      db.regularClasses = db.regularClasses.filter(c => c.id !== classId);
      db.classSessions = db.classSessions.filter(s => s.classId !== classId);
      saveDB(true);
      renderAll();
    }
  }

  function openClassSessionModal(classId, encodedSession = null, defaultDate = null) {
    const rc = getRegularClass(classId);
    const existing = encodedSession ? JSON.parse(decodeURIComponent(encodedSession)) : null;

    document.getElementById('classSessionModalTitle').textContent = `🏫 ${rc.name}`;
    document.getElementById('csId').value = existing && existing.id ? existing.id : '';
    document.getElementById('csClassId').value = classId;
    document.getElementById('csDate').value = existing ? existing.date : (defaultDate || todayISO());
    document.getElementById('csTime').value = existing ? existing.time : (rc.time || '15:00');
    document.getElementById('csTeacherId').innerHTML = buildTeacherOptionsHTML(existing?.teacherId || rc.teacherId);
    document.getElementById('csSpaceId').innerHTML = buildSpaceOptionsHTML(existing?.spaceId || rc.spaceId);

    const collabTchId = existing ? (existing.collabTeacherId || '') : (rc.collabTeacherId || '');
    document.getElementById('csHasCollab').checked = Boolean(collabTchId);
    document.getElementById('csCollabTeacherId').innerHTML = buildTeacherOptionsHTML(collabTchId || (db.teachers[1]?.id || ''));
    document.getElementById('csCollabPayType').value = existing?.collabPayType || rc.collabPayType || 'FIXED';
    document.getElementById('csCollabPayValue').value = Number(existing?.collabPayValue ?? rc.collabPayValue ?? 40);
    toggleCollabBox('cs');

    document.getElementById('csStatus').value = existing ? existing.status : 'COMPLETED';
    document.getElementById('csContent').value = existing ? (existing.content || '') : '';
    document.getElementById('btnDeleteClassSession').style.display = (existing && existing.id) ? 'inline-flex' : 'none';

    activeClassSessionContentIds = new Set(existing ? (existing.contentIds || []) : []);
    document.getElementById('csContentSearchInput').value = '';
    renderClassSessionContentSelector();

    const enrolledIds = rc.studentIds || [];
    const presentSet = new Set(existing ? (existing.presentStudentIds || []) : enrolledIds);
    const attBox = document.getElementById('csAttendanceList');
    if (enrolledIds.length === 0) {
      attBox.innerHTML = `<div style="font-size:0.8rem; color:var(--on-surface-variant);">Nenhum aluno matriculado nesta turma ainda.</div>`;
    } else {
      attBox.innerHTML = enrolledIds.map(sid => {
        const stu = getStudent(sid);
        const isPres = presentSet.has(sid);
        return `
          <label style="display:flex; align-items:center; justify-content:space-between; padding:6px 4px; border-bottom:1px solid #edf1f7; cursor:pointer; font-size:0.84rem; margin:0;">
            <span><b>${stu.name}</b></span>
            <span style="display:flex; align-items:center; gap:6px;">
              <input type="checkbox" class="cs-att-chk" value="${sid}" ${isPres ? 'checked' : ''} />
              <span style="font-size:0.75rem; color:var(--success); font-weight:700;">Presente</span>
            </span>
          </label>
        `;
      }).join('');
    }

    document.getElementById('classSessionModal').classList.add('open');
  }

  function toggleClassSessionContent(cid, checked) {
    if (checked) activeClassSessionContentIds.add(cid);
    else activeClassSessionContentIds.delete(cid);
  }

  function renderClassSessionContentSelector() {
    const box = document.getElementById('csStandardContentsSelector');
    if (db.contents.length === 0) {
      box.innerHTML = `<div style="font-size:0.78rem; color:var(--on-surface-variant); padding:6px;">Nenhum conteúdo cadastrado.</div>`;
      return;
    }
    const q = normalizeText(document.getElementById('csContentSearchInput').value.trim());
    const filtered = db.contents
      .filter(c => activeClassSessionContentIds.has(c.id) || !q || normalizeText(`${c.subject} ${c.topic} ${c.skill}`).includes(q))
      .sort((a, b) => {
        const aSel = activeClassSessionContentIds.has(a.id) ? 0 : 1;
        const bSel = activeClassSessionContentIds.has(b.id) ? 0 : 1;
        if (aSel !== bSel) return aSel - bSel;
        return a.subject.localeCompare(b.subject) || a.topic.localeCompare(b.topic);
      });

    box.innerHTML = filtered.map(c => {
      const checked = activeClassSessionContentIds.has(c.id);
      return `
        <label style="display:flex; align-items:flex-start; gap:8px; padding:6px 4px; border-bottom:1px solid #edf1f7; cursor:pointer; font-size:0.8rem; margin:0; background:${checked ? '#f5f3ff' : 'transparent'};">
          <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleClassSessionContent('${c.id}', this.checked)" style="margin-top:2px;" />
          <span><b>[${c.subject}] ${c.topic}:</b> <span style="color:var(--on-surface-variant);">${c.skill}</span></span>
        </label>
      `;
    }).join('');
  }

  function saveClassSession() {
    const id = document.getElementById('csId').value;
    const classId = document.getElementById('csClassId').value;
    const date = document.getElementById('csDate').value;
    const time = document.getElementById('csTime').value;
    const teacherId = document.getElementById('csTeacherId').value;
    const spaceId = document.getElementById('csSpaceId').value;
    const hasCollab = document.getElementById('csHasCollab').checked;
    const status = document.getElementById('csStatus').value;
    const content = document.getElementById('csContent').value.trim();
    const contentIds = [...activeClassSessionContentIds];
    const presentStudentIds = [...document.querySelectorAll('.cs-att-chk:checked')].map(el => el.value);

    const record = {
      id: id || ('cs_' + Date.now()),
      classId,
      teacherId,
      collabTeacherId: hasCollab ? document.getElementById('csCollabTeacherId').value : '',
      collabPayType: document.getElementById('csCollabPayType').value,
      collabPayValue: hasCollab ? Number(document.getElementById('csCollabPayValue').value || 0) : 0,
      spaceId,
      date,
      time,
      status,
      contentIds,
      content,
      presentStudentIds
    };

    if (id) {
      const idx = db.classSessions.findIndex(s => s.id === id);
      if (idx >= 0) db.classSessions[idx] = record;
    } else {
      db.classSessions.push(record);
    }

    saveDB(true);
    closeModal('classSessionModal');
    renderAll();
  }

  function deleteClassSession() {
    const id = document.getElementById('csId').value;
    if (!id) return;
    if (confirm('Excluir este registro de aula da turma?')) {
      db.classSessions = db.classSessions.filter(s => s.id !== id);
      saveDB(true);
      closeModal('classSessionModal');
      renderAll();
    }
  }

  function openClassHistoryModal(classId) {
    const rc = getRegularClass(classId);
    const tch = getTeacher(rc.teacherId);
    const spc = getSpace(rc.spaceId);
    const sessions = db.classSessions
      .filter(s => s.classId === classId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));

    document.getElementById('classHistoryModalTitle').textContent = `📜 Histórico — ${rc.name}`;
    const enrolledHtml = (rc.studentIds || []).map(sid => `<span class="student-chip">👤 ${getStudent(sid).name}</span>`).join('');

    const sessionsHtml = sessions.length === 0
      ? `<div class="card" style="font-size:0.84rem; color:var(--on-surface-variant);">Nenhuma aula registrada para esta turma ainda.</div>`
      : sessions.map(cs => {
          const encoded = encodeURIComponent(JSON.stringify(cs));
          const presentNames = (cs.presentStudentIds || []).map(sid => getStudent(sid).name).join(', ') || 'Nenhum';
          const absentIds = (rc.studentIds || []).filter(sid => !(cs.presentStudentIds || []).includes(sid));
          const absentNames = absentIds.map(sid => getStudent(sid).name).join(', ');
          return `
            <div class="card" style="padding:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong>📅 ${fmtDateBR(cs.date)} às ${cs.time}</strong>
                <span class="badge ${cs.status === 'COMPLETED' ? 'badge-completed' : 'badge-scheduled'}">${cs.status === 'COMPLETED' ? 'Dada' : cs.status}</span>
              </div>
              ${cs.collabTeacherId ? `<div style="margin-top:4px;"><span class="badge badge-collab">${formatCollabRuleText(cs)}</span></div>` : ''}
              ${getLessonContentBadgesHTML(cs)}
              ${cs.content ? `<div class="card-sub" style="margin-top:4px;"><b>Atividade:</b> ${cs.content}</div>` : ''}
              <div class="card-sub" style="margin-top:4px; color:var(--success);">✅ <b>Presentes (${(cs.presentStudentIds || []).length}):</b> ${presentNames}</div>
              ${absentNames ? `<div class="card-sub" style="color:var(--danger);">❌ <b>Ausentes (${absentIds.length}):</b> ${absentNames}</div>` : ''}
              <div class="btn-group" style="margin-top:8px;">
                <button class="btn btn-purple-tonal btn-sm" onclick="closeModal('classHistoryModal'); openClassSessionModal('${classId}', '${encoded}')">✏️ Editar</button>
              </div>
            </div>
          `;
        }).join('');

    document.getElementById('classHistoryModalBody').innerHTML = `
      <div class="card" style="padding:12px;">
        <div style="font-size:0.8rem; color:var(--on-surface-variant); margin-bottom:6px;">
          <b>Matéria:</b> ${rc.subject} • <b>Titular:</b> ${tch.name} • <b>Sala:</b> ${spc.name}
        </div>
        <div style="font-size:0.78rem; font-weight:700; margin-bottom:4px;">Alunos Matriculados (${(rc.studentIds || []).length}):</div>
        <div>${enrolledHtml || 'Nenhum aluno.'}</div>
        <button class="btn btn-purple btn-sm btn-block" style="margin-top:10px;" onclick="closeModal('classHistoryModal'); openClassSessionModal('${classId}')">+ Registrar Nova Aula desta Turma</button>
      </div>
      <div class="section-title">Aulas Realizadas (${sessions.length})</div>
      ${sessionsHtml}
    `;
    document.getElementById('classHistoryModal').classList.add('open');
  }

  /* =========================================================
     6. ABA CONTEÚDOS PADRONIZADOS
  ========================================================= */
  function renderConteudos() {
    const subjects = [...new Set(db.contents.map(c => c.subject).filter(Boolean))].sort();
    const filterEl = document.getElementById('contentSubjectFilter');
    const prevVal = filterEl.value;
    filterEl.innerHTML = `<option value="ALL">Todas as Matérias</option>` +
      subjects.map(sub => `<option value="${sub}">${sub}</option>`).join('');
    if (prevVal && (prevVal === 'ALL' || subjects.includes(prevVal))) filterEl.value = prevVal;

    const chosenSub = filterEl.value;
    const q = normalizeText(document.getElementById('contentSearchInput').value.trim());

    const filtered = db.contents
      .filter(c => {
        const matchSub = chosenSub === 'ALL' || c.subject === chosenSub;
        const matchText = !q || normalizeText(`${c.subject} ${c.topic} ${c.skill}`).includes(q);
        return matchSub && matchText;
      })
      .sort((a, b) => a.subject.localeCompare(b.subject) || a.topic.localeCompare(b.topic));

    document.getElementById('contentResultsCount').textContent = `${filtered.length} de ${db.contents.length} item(ns)`;

    const listEl = document.getElementById('contentsList');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="card" style="text-align:center; color:var(--on-surface-variant);">Nenhum conteúdo encontrado para esta busca.</div>`;
      return;
    }

    listEl.innerHTML = `
      <div class="content-list-container">
        ${filtered.map(c => `
          <div class="content-list-row">
            <div style="flex:1; min-width:0;">
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span class="badge badge-scheduled">${c.subject}</span>
                <strong style="font-size:0.92rem; color:var(--on-surface);">${c.topic}</strong>
              </div>
              <div style="font-size:0.79rem; color:var(--on-surface-variant); margin-top:4px; line-height:1.35;">
                <b>Habilidade:</b> ${c.skill}
              </div>
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button class="btn btn-tonal btn-sm" onclick="openContentModal('${c.id}')" title="Editar">✏️</button>
              <button class="btn btn-danger btn-sm" onclick="deleteStandardContent('${c.id}')" title="Excluir">🗑️</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function openContentModal(id = null) {
    document.getElementById('cntId').value = id || '';
    if (id) {
      const c = getContentById(id);
      document.getElementById('contentModalTitle').textContent = 'Editar Conteúdo Padronizado';
      document.getElementById('cntSubject').value = c.subject;
      document.getElementById('cntTopic').value = c.topic;
      document.getElementById('cntSkill').value = c.skill;
    } else {
      document.getElementById('contentModalTitle').textContent = 'Novo Conteúdo Padronizado';
      document.getElementById('cntSubject').value = '';
      document.getElementById('cntTopic').value = '';
      document.getElementById('cntSkill').value = '';
    }
    document.getElementById('contentModal').classList.add('open');
  }

  function saveStandardContent() {
    const id = document.getElementById('cntId').value;
    const subject = document.getElementById('cntSubject').value.trim();
    const topic = document.getElementById('cntTopic').value.trim();
    const skill = document.getElementById('cntSkill').value.trim();
    if (!subject || !topic) return alert('Preencha pelo menos a Matéria e o Assunto.');

    if (id) {
      const idx = db.contents.findIndex(c => c.id === id);
      if (idx >= 0) db.contents[idx] = { id, subject, topic, skill };
    } else {
      db.contents.push({ id: 'c_' + Date.now(), subject, topic, skill });
    }
    saveDB(true);
    closeModal('contentModal');
    renderAll();
  }

  function deleteStandardContent(id) {
    if (confirm('Excluir este conteúdo padronizado?')) {
      db.contents = db.contents.filter(c => c.id !== id);
      db.evaluations = db.evaluations.filter(e => e.contentId !== id);
      saveDB(true);
      renderAll();
    }
  }

  /* =========================================================
     7. DASHBOARD DO ALUNO
  ========================================================= */
  function openStudentDashboard(studentId) {
    const stu = getStudent(studentId);
    document.getElementById('dashStudentId').value = studentId;
    document.getElementById('dashModalTitle').textContent = `📊 Dashboard — ${stu.name}`;
    document.getElementById('biSubjectSearchInput').value = '';
    document.getElementById('dashEvalSearchInput').value = '';

    const relevant = getRelevantContentsForStudent(studentId);
    selectedBiContentIds = new Set(relevant.map(c => c.id));

    switchDashSubTab('bi', document.getElementById('subBtnBi'));
    renderStudentDashboardContent();
    document.getElementById('studentDashboardModal').classList.add('open');
  }

  function switchDashSubTab(pane, btnEl) {
    ['dashPaneBi', 'dashPaneEval', 'dashPaneHist'].forEach(id => document.getElementById(id).style.display = 'none');
    document.querySelectorAll('#studentDashboardModal .sub-tab-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    if (pane === 'bi') {
      document.getElementById('dashPaneBi').style.display = 'block';
      renderStudentBiCharts();
    } else if (pane === 'eval') {
      document.getElementById('dashPaneEval').style.display = 'block';
      renderDashEvaluationsList();
    } else if (pane === 'hist') {
      document.getElementById('dashPaneHist').style.display = 'block';
    }
  }

  function getRelevantContentsForStudent(studentId) {
    const stu = getStudent(studentId);
    const stuSubjectsLower = normalizeText(stu.subjects || '');
    const evaluatedIds = new Set(db.evaluations.filter(e => e.studentId === studentId).map(e => e.contentId));
    const studiedIds = new Set();
    db.lessons.filter(l => l.studentId === studentId).forEach(l => (l.contentIds || []).forEach(id => studiedIds.add(id)));
    db.classSessions.filter(cs => (cs.presentStudentIds || []).includes(studentId)).forEach(cs => (cs.contentIds || []).forEach(id => studiedIds.add(id)));

    const matched = db.contents.filter(c =>
      evaluatedIds.has(c.id) ||
      studiedIds.has(c.id) ||
      (stuSubjectsLower && stuSubjectsLower.includes(normalizeText(c.subject)))
    );
    return matched.length > 0 ? matched : db.contents;
  }

  function getStudentEvaluationLevel(studentId, contentId) {
    const ev = db.evaluations.find(e => e.studentId === studentId && e.contentId === contentId);
    return ev ? Number(ev.level) : 0;
  }

  function setStudentEvaluationLevel(studentId, contentId, level) {
    const idx = db.evaluations.findIndex(e => e.studentId === studentId && e.contentId === contentId);
    if (idx >= 0) {
      db.evaluations[idx].level = Number(level);
      db.evaluations[idx].updatedAt = todayISO();
    } else {
      db.evaluations.push({ studentId, contentId, level: Number(level), updatedAt: todayISO() });
    }
    selectedBiContentIds.add(contentId);
    saveDB(true);
    renderDashEvaluationsList();
    renderStudentBiCharts();
  }

  function renderBiSubjectChips() {
    const q = normalizeText(document.getElementById('biSubjectSearchInput').value.trim());
    const chipsEl = document.getElementById('biSubjectChips');
    const filtered = db.contents.filter(c => !q || normalizeText(`${c.subject} ${c.topic}`).includes(q));
    chipsEl.innerHTML = filtered.map(c => {
      const active = selectedBiContentIds.has(c.id);
      return `<span class="bi-chip ${active ? 'selected' : ''}" onclick="toggleBiSubject('${c.id}')">${c.topic}</span>`;
    }).join('');
  }

  function renderDashEvaluationsList() {
    const studentId = document.getElementById('dashStudentId').value;
    const stuLessons = db.lessons.filter(l => l.studentId === studentId);
    const stuClassSessions = db.classSessions.filter(cs => cs.status === 'COMPLETED' && (cs.presentStudentIds || []).includes(studentId));
    const q = normalizeText(document.getElementById('dashEvalSearchInput').value.trim());

    const filteredContents = db.contents
      .filter(c => !q || normalizeText(`${c.subject} ${c.topic} ${c.skill}`).includes(q))
      .sort((a, b) => a.subject.localeCompare(b.subject) || a.topic.localeCompare(b.topic));

    const evalListEl = document.getElementById('dashContentEvaluationsList');
    if (filteredContents.length === 0) {
      evalListEl.innerHTML = `<div class="card">Nenhum conteúdo encontrado para esta busca.</div>`;
      return;
    }

    evalListEl.innerHTML = filteredContents.map(c => {
      const curLvl = getStudentEvaluationLevel(studentId, c.id);
      const indivTimes = stuLessons.filter(l => l.status === 'COMPLETED' && (l.contentIds || []).includes(c.id)).length;
      const classTimes = stuClassSessions.filter(cs => (cs.contentIds || []).includes(c.id)).length;
      const totalTimes = indivTimes + classTimes;
      return `
        <div class="card" style="padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div>
              <span class="badge badge-scheduled">${c.subject}</span>
              <strong style="font-size:0.94rem; margin-left:4px;">${c.topic}</strong>
              <div class="card-sub">${c.skill}</div>
            </div>
            <span style="font-size:0.72rem; color:var(--on-surface-variant); white-space:nowrap;">${totalTimes} aula(s)</span>
          </div>
          <div class="level-pills">
            ${[1, 2, 3, 4, 5].map(lvl => `
              <button class="lvl-btn ${curLvl === lvl ? 'active-' + lvl : ''}" onclick="setStudentEvaluationLevel('${studentId}', '${c.id}', ${lvl})">
                ${lvl}★
              </button>
            `).join('')}
          </div>
          <div style="font-size:0.72rem; color:var(--on-surface-variant); margin-top:4px; text-align:right;">
            Status: <b>${curLvl ? LEVEL_LABELS[curLvl] : 'Não avaliado'}</b>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderStudentDashboardContent() {
    const studentId = document.getElementById('dashStudentId').value;
    const stuLessons = db.lessons.filter(l => l.studentId === studentId).sort((a, b) => b.date.localeCompare(a.date));
    const stuClassSessions = db.classSessions.filter(cs => cs.status === 'COMPLETED' && (cs.presentStudentIds || []).includes(studentId));
    const completedCount = stuLessons.filter(l => l.status === 'COMPLETED').length + stuClassSessions.length;
    const stuPackages = db.packages.filter(p => p.studentId === studentId);
    const stuPayments = db.payments.filter(p => p.studentId === studentId).sort((a, b) => b.date.localeCompare(a.date));
    const enrolledClasses = db.regularClasses.filter(rc => (rc.studentIds || []).includes(studentId));

    const evals = db.evaluations.filter(e => e.studentId === studentId && e.level > 0);
    const avgLevel = evals.length > 0 ? (evals.reduce((a, b) => a + b.level, 0) / evals.length).toFixed(1) : '—';

    document.getElementById('dashKpiGrid').innerHTML = `
      <div class="kpi-box">
        <div class="kpi-label">AULAS CONCLUÍDAS</div>
        <div class="kpi-val" style="color:var(--primary);">${completedCount} <span style="font-size:0.75rem; font-weight:600; color:var(--on-surface-variant);">(${stuClassSessions.length} em turma)</span></div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">MÉDIA DE DOMÍNIO</div>
        <div class="kpi-val" style="color:var(--success);">${avgLevel} <span style="font-size:0.78rem; font-weight:600; color:var(--on-surface-variant);">/ 5.0</span></div>
      </div>
    `;

    renderBiSubjectChips();
    renderStudentBiCharts();
    renderDashEvaluationsList();

    const clsListEl = document.getElementById('dashStudentClassesList');
    clsListEl.innerHTML = enrolledClasses.length === 0
      ? '<div class="card" style="font-size:0.84rem; color:var(--on-surface-variant);">Não está matriculado em turmas regulares.</div>'
      : enrolledClasses.map(rc => `
          <div class="card" style="padding:10px 14px; display:flex; justify-content:space-between; align-items:center;">
            <div>
              <strong>🏫 ${rc.name}</strong>
              <div class="card-sub">${rc.subject} • ${getTeacher(rc.teacherId).name}</div>
            </div>
            <span class="badge badge-class">${rc.status === 'ACTIVE' ? 'Ativa' : 'Encerrada'}</span>
          </div>
        `).join('');

    const pkgHistEl = document.getElementById('dashPackagesHistoryList');
    pkgHistEl.innerHTML = stuPackages.length === 0
      ? '<div class="card">Nenhum pacote registrado.</div>'
      : [...stuPackages].reverse().map(pkg => {
          const stats = getPackageStats(pkg);
          return `
            <div class="card" style="padding:12px;">
              <div style="display:flex; justify-content:space-between;">
                <strong>Ciclo #${pkg.cycleNumber || 1} • ${pkg.billingType === 'PACKAGE' ? pkg.totalLessons + ' Aulas' : pkg.billingType}</strong>
                <span class="badge ${pkg.paid ? 'badge-completed' : 'badge-absent'}">${pkg.paid ? 'Pago' : 'Em aberto'} • ${fmtBRL(pkg.price)}</span>
              </div>
              <div class="card-sub">Início: ${fmtDateBR(pkg.startDate)} • Modo: ${pkg.scheduleMode} ${pkg.billingType === 'PACKAGE' ? `• Concluídas: ${stats.completed}/${pkg.totalLessons}` : ''}</div>
            </div>
          `;
        }).join('');

    const payHistEl = document.getElementById('dashPaymentsHistoryList');
    payHistEl.innerHTML = stuPayments.length === 0
      ? '<div class="card" style="font-size:0.84rem; color:var(--on-surface-variant);">Nenhum pagamento registrado para este aluno.</div>'
      : stuPayments.map(p => `
          <div class="card" style="padding:10px 14px; display:flex; justify-content:space-between; align-items:center;">
            <div>
              <strong style="font-size:0.88rem;">${p.period || 'Pagamento'}</strong>
              <div class="card-sub">📅 ${fmtDateBR(p.date)} ${p.lessonId ? '• Aula Avulsa' : '• Plano/Pacote'}</div>
            </div>
            <span class="badge badge-completed">+ ${fmtBRL(p.amount)}</span>
          </div>
        `).join('');

    const combinedLessons = [
      ...stuLessons.map(l => ({ ...l, _kind: 'INDIV' })),
      ...db.classSessions
        .filter(cs => {
          const rc = getRegularClass(cs.classId);
          return (rc.studentIds || []).includes(studentId) || (cs.presentStudentIds || []).includes(studentId);
        })
        .map(cs => ({
          ...cs,
          _kind: 'CLASS',
          className: getRegularClass(cs.classId).name,
          studentPresent: (cs.presentStudentIds || []).includes(studentId)
        }))
    ].sort((a, b) => b.date.localeCompare(a.date));

    const lesHistEl = document.getElementById('dashLessonsHistoryList');
    const statusPt = { COMPLETED: '✅ Dada', ABSENT: '❌ Falta', RESCHEDULED: '🔄 Remarcada', CANCELED: '🚫 Cancelada', SCHEDULED: '📅 Agendada' };
    lesHistEl.innerHTML = combinedLessons.length === 0
      ? '<div class="card">Nenhuma aula registrada para este aluno.</div>'
      : combinedLessons.map(item => {
          if (item._kind === 'CLASS') {
            return `
              <div class="card" style="padding:12px; border-left:4px solid var(--purple);">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                  <strong>🏫 ${item.className} • ${fmtDateBR(item.date)}</strong>
                  <span class="badge ${item.studentPresent ? 'badge-completed' : 'badge-absent'}">${item.studentPresent ? 'Presente' : 'Ausente'}</span>
                </div>
                ${getLessonContentBadgesHTML(item)}
                ${item.content ? `<div class="card-sub" style="margin-top:4px;"><b>Atividade:</b> ${item.content}</div>` : ''}
              </div>
            `;
          }
          const isAdhoc = !item.packageId || item.bookingType === 'ADHOC';
          const finTag = isAdhoc && Number(item.price) > 0
            ? `<span class="badge ${item.paid ? 'badge-completed' : 'badge-absent'}" style="margin-left:4px;">${item.paid ? 'Pago' : 'Em aberto'} • ${fmtBRL(item.price)}</span>`
            : '';
          const collabStr = item.collabTeacherId ? ` + ${getTeacher(item.collabTeacherId).name}` : '';
          return `
            <div class="card" style="padding:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                <strong>📅 ${fmtDateBR(item.date)} (${item.time}) • ${getTeacher(item.teacherId).name}${collabStr}</strong>
                <div>
                  <span style="font-size:0.78rem; font-weight:700;">${statusPt[item.status] || item.status}</span>
                  ${finTag}
                </div>
              </div>
              ${getLessonContentBadgesHTML(item)}
              ${item.content ? `<div class="card-sub" style="margin-top:4px;"><b>Detalhe:</b> ${item.content}</div>` : ''}
              ${item.notes ? `<div class="card-sub"><b>Obs.:</b> ${item.notes}</div>` : ''}
            </div>
          `;
        }).join('');
  }

  function toggleBiSubject(contentId) {
    if (selectedBiContentIds.has(contentId)) selectedBiContentIds.delete(contentId);
    else selectedBiContentIds.add(contentId);
    renderBiSubjectChips();
    renderStudentBiCharts();
  }

  function toggleAllBiSubjects(selectAll) {
    if (selectAll) selectedBiContentIds = new Set(db.contents.map(c => c.id));
    else selectedBiContentIds.clear();
    renderBiSubjectChips();
    renderStudentBiCharts();
  }

  /* --- MOTOR DE GRÁFICOS OFFLINE --- */
  function renderStudentBiCharts() {
    const studentId = document.getElementById('dashStudentId').value;
    const mode = document.getElementById('biChartMode').value;
    const target = Number(document.getElementById('biTargetLevel').value || 4);

    document.getElementById('radarChartContainer').style.display = (mode === 'BOTH' || mode === 'RADAR') ? 'block' : 'none';
    document.getElementById('barChartContainer').style.display = (mode === 'BOTH' || mode === 'BAR') ? 'block' : 'none';

    const items = db.contents
      .filter(c => selectedBiContentIds.has(c.id))
      .map(c => ({
        label: c.topic,
        value: getStudentEvaluationLevel(studentId, c.id)
      }));

    drawRadarChart(document.getElementById('studentRadarCanvas'), items, target);
    drawBarChart(document.getElementById('studentBarCanvas'), items, target);
  }

  function drawRadarChart(canvas, items, targetLevel) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    if (items.length < 3) {
      ctx.fillStyle = '#64748b';
      ctx.font = '13px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Selecione pelo menos 3 assuntos acima para formar o diagrama de aranha.', W / 2, H / 2);
      return;
    }

    const cx = W / 2;
    const cy = H / 2 + 6;
    const maxRadius = Math.min(W, H) / 2 - 54;
    const levels = 5;
    const n = items.length;
    const stepAngle = (Math.PI * 2) / n;

    for (let lvl = 1; lvl <= levels; lvl++) {
      const r = (maxRadius / levels) * lvl;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const angle = -Math.PI / 2 + i * stepAngle;
        const x = cx + r * Math.cos(angle);
        const y = cy + r * Math.sin(angle);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = lvl === levels ? '#b0bac9' : '#dde3ee';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#80868b';
      ctx.font = '10px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(lvl), cx + 8, cy - r + 3);
    }

    for (let i = 0; i < n; i++) {
      const angle = -Math.PI / 2 + i * stepAngle;
      const x = cx + maxRadius * Math.cos(angle);
      const y = cy + maxRadius * Math.sin(angle);

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.strokeStyle = '#d3dae6';
      ctx.stroke();

      const lx = cx + (maxRadius + 22) * Math.cos(angle);
      const ly = cy + (maxRadius + 22) * Math.sin(angle);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px Segoe UI, sans-serif';
      ctx.textAlign = Math.cos(angle) > 0.2 ? 'left' : (Math.cos(angle) < -0.2 ? 'right' : 'center');
      const shortLbl = items[i].label.length > 16 ? items[i].label.slice(0, 15) + '…' : items[i].label;
      ctx.fillText(shortLbl, lx, ly + 4);
    }

    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const angle = -Math.PI / 2 + i * stepAngle;
      const r = (maxRadius / levels) * targetLevel;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    const pts = [];
    for (let i = 0; i < n; i++) {
      const angle = -Math.PI / 2 + i * stepAngle;
      const r = (maxRadius / levels) * Math.max(0.2, items[i].value);
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      pts.push({ x, y, val: items[i].value });
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(37, 99, 235, 0.20)';
    ctx.fill();
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    pts.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = p.val > 0 ? '#2563eb' : '#9aa0a6';
      ctx.fill();
    });
  }

  function drawBarChart(canvas, items, targetLevel) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    if (items.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '13px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Selecione ao menos 1 assunto acima para gerar o gráfico de barras.', W / 2, H / 2);
      return;
    }

    const padLeft = 32;
    const padRight = 16;
    const padTop = 20;
    const padBottom = 56;
    const plotW = W - padLeft - padRight;
    const plotH = H - padTop - padBottom;

    for (let lvl = 0; lvl <= 5; lvl++) {
      const y = padTop + plotH - (lvl / 5) * plotH;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(W - padRight, y);
      ctx.strokeStyle = lvl === 0 ? '#9aa0a6' : '#e6ebf3';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '11px Segoe UI, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(lvl), padLeft - 8, y + 4);
    }

    const targetY = padTop + plotH - (targetLevel / 5) * plotH;
    ctx.beginPath();
    ctx.setLineDash([5, 4]);
    ctx.moveTo(padLeft, targetY);
    ctx.lineTo(W - padRight, targetY);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([]);

    const slotW = plotW / items.length;
    const barW = Math.min(38, slotW * 0.62);

    items.forEach((item, idx) => {
      const x = padLeft + idx * slotW + (slotW - barW) / 2;
      const barH = (item.value / 5) * plotH;
      const y = padTop + plotH - barH;

      ctx.fillStyle = item.value >= targetLevel ? '#059669' : (item.value > 0 ? '#2563eb' : '#dadce0');
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, y, barW, Math.max(2, barH), [6, 6, 0, 0]) : ctx.rect(x, y, barW, Math.max(2, barH));
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.value > 0 ? item.value.toFixed(0) : '0', x + barW / 2, y - 5);

      ctx.save();
      ctx.translate(x + barW / 2, padTop + plotH + 10);
      ctx.rotate(-Math.PI / 6);
      ctx.fillStyle = '#3c4043';
      ctx.font = '10px Segoe UI, sans-serif';
      ctx.textAlign = 'right';
      const lbl = item.label.length > 14 ? item.label.slice(0, 13) + '…' : item.label;
      ctx.fillText(lbl, 0, 4);
      ctx.restore();
    });
  }

  /* =========================================================
     8. ABA HOJE & EVENTOS DO DIA
  ========================================================= */
  function getEventsForDate(dateISO) {
    const dow = new Date(dateISO + 'T12:00:00').getDay();
    const materialized = db.lessons.filter(l => l.date === dateISO).map(l => ({ ...l, _entryType: 'INDIV' }));
    const result = [...materialized];

    db.schedules.filter(sch => Number(sch.dayOfWeek) === dow).forEach(sch => {
      if (materialized.some(m => m.scheduleId === sch.id)) return;
      const stu = getStudent(sch.studentId);
      const pkg = getActivePackage(sch.studentId);

      if (pkg && pkg.scheduleMode === 'FIXED') {
        if (pkg.startDate && dateISO < pkg.startDate) return;
        if (pkg.billingType === 'PACKAGE' && Number(pkg.totalLessons) > 0) {
          if (getPackageStats(pkg).isFinished) return;
        }
      }

      result.push({
        id: null,
        _entryType: 'INDIV',
        studentId: sch.studentId,
        teacherId: sch.teacherId || stu.defaultTeacherId || (db.teachers[0]?.id || ''),
        collabTeacherId: '',
        collabPayType: 'PERCENT',
        collabPayValue: 0,
        spaceId: sch.spaceId || stu.defaultSpaceId || (db.spaces[0]?.id || ''),
        scheduleId: sch.id,
        packageId: pkg ? pkg.id : null,
        bookingType: 'FIXED',
        date: dateISO,
        time: sch.time,
        status: 'SCHEDULED',
        contentIds: [],
        content: '',
        notes: '',
        price: (!pkg || pkg.billingType === 'PER_LESSON') ? Number(stu.price) : 0,
        paid: pkg ? pkg.paid : false
      });
    });

    const materializedClasses = db.classSessions.filter(cs => cs.date === dateISO).map(cs => ({ ...cs, _entryType: 'CLASS' }));
    result.push(...materializedClasses);

    db.regularClasses.filter(rc => rc.status === 'ACTIVE' && Number(rc.dayOfWeek) === dow).forEach(rc => {
      if (rc.startDate && dateISO < rc.startDate) return;
      if (materializedClasses.some(mc => mc.classId === rc.id)) return;
      result.push({
        id: null,
        _entryType: 'CLASS',
        classId: rc.id,
        teacherId: rc.teacherId,
        collabTeacherId: rc.collabTeacherId || '',
        collabPayType: rc.collabPayType || 'FIXED',
        collabPayValue: rc.collabPayValue || 0,
        spaceId: rc.spaceId,
        date: dateISO,
        time: rc.time || '15:00',
        status: 'SCHEDULED',
        contentIds: [],
        content: '',
        presentStudentIds: [...(rc.studentIds || [])]
      });
    });

    return result.sort((a, b) => a.time.localeCompare(b.time));
  }

  function renderLessonCardHTML(item) {
    if (item._entryType === 'CLASS') {
      const rc = getRegularClass(item.classId);
      const tch = getTeacher(item.teacherId || rc.teacherId);
      const spc = getSpace(item.spaceId || rc.spaceId);
      const encoded = encodeURIComponent(JSON.stringify(item));
      const enrolledCount = (rc.studentIds || []).length;
      const presentCount = (item.presentStudentIds || []).length;
      const collabBadge = item.collabTeacherId ? `<span class="badge badge-collab" style="margin-left:4px;">${formatCollabRuleText(item)}</span>` : '';
      return `
        <div class="card" style="border-left:4px solid var(--purple);">
          <div class="card-header">
            <div>
              <div style="font-size:0.76rem; font-weight:700; color:var(--purple);">⏰ ${item.time} • 🏫 Turma Regular • ${rc.subject}</div>
              <div class="card-title">${rc.name}</div>
              <div class="card-sub">👨‍🏫 ${tch.name} • 📍 ${spc.name} • 👥 ${enrolledCount} aluno(s)</div>
            </div>
            <div style="text-align:right;">
              <span class="badge ${item.status === 'COMPLETED' ? 'badge-completed' : (item.status === 'CANCELED' ? 'badge-canceled' : 'badge-class')}">
                ${item.status === 'COMPLETED' ? `Dada (${presentCount}/${enrolledCount})` : (item.status === 'CANCELED' ? 'Cancelada' : 'Agendada')}
              </span>
              ${collabBadge}
            </div>
          </div>
          ${getLessonContentBadgesHTML(item)}
          ${item.content ? `<div style="font-size:0.82rem; margin-top:6px; background:#f8f5ff; padding:8px; border-radius:8px;"><b>Atividade:</b> ${item.content}</div>` : ''}
          <div class="btn-group">
            <button class="btn btn-purple btn-sm" onclick="openClassSessionModal('${item.classId}', '${encoded}', '${item.date}')">✅ Registrar Aula / Chamada</button>
            <button class="btn btn-purple-tonal btn-sm" onclick="openClassHistoryModal('${item.classId}')">📜 Histórico</button>
          </div>
        </div>
      `;
    }

    const statusMap = {
      SCHEDULED: ['Agendada', 'badge-scheduled'],
      COMPLETED: ['Dada', 'badge-completed'],
      ABSENT: ['Falta', 'badge-absent'],
      RESCHEDULED: ['Remarcada', 'badge-rescheduled'],
      CANCELED: ['Cancelada', 'badge-canceled']
    };
    const typeTag = { FIXED: 'Fixo', SCHEDULED: 'Agendado (Pacote)', ADHOC: 'Avulso' };
    const stu = getStudent(item.studentId);
    const tch = getTeacher(item.teacherId || stu.defaultTeacherId);
    const spc = getSpace(item.spaceId || stu.defaultSpaceId);
    const [stLabel, stClass] = statusMap[item.status] || statusMap.SCHEDULED;
    const encodedItem = encodeURIComponent(JSON.stringify(item));
    const isAdhoc = !item.packageId || item.bookingType === 'ADHOC';
    const paidBadge = isAdhoc && Number(item.price) > 0
      ? `<span class="badge ${item.paid ? 'badge-completed' : 'badge-absent'}" style="margin-left:4px;">${item.paid ? 'Pago' : fmtBRL(item.price)}</span>`
      : '';
    const collabBadge = item.collabTeacherId
      ? `<div style="margin-top:4px;"><span class="badge badge-collab">${formatCollabRuleText(item)}</span></div>`
      : '';

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <div style="font-size:0.76rem; font-weight:700; color:var(--primary);">⏰ ${item.time} • ${typeTag[item.bookingType] || 'Aula'} • ${stu.subjects}</div>
            <div class="card-title">${stu.name}</div>
            <div class="card-sub">👨‍🏫 ${tch.name} • 📍 ${spc.name}</div>
            ${collabBadge}
          </div>
          <div style="text-align:right;">
            <span class="badge ${stClass}">${stLabel}</span>
            ${paidBadge}
          </div>
        </div>
        ${getLessonContentBadgesHTML(item)}
        ${item.content ? `<div style="font-size:0.82rem; margin-top:6px; background:#f4f7fb; padding:8px; border-radius:8px;"><b>Detalhe:</b> ${item.content}</div>` : ''}
        ${item.notes ? `<div style="font-size:0.8rem; margin-top:4px; color:var(--on-surface-variant);"><b>Obs. Pais:</b> ${item.notes}</div>` : ''}
        <div class="btn-group">
          <button class="btn btn-success btn-sm" onclick="quickStatus('${encodedItem}', 'COMPLETED')">✅ Dada</button>
          <button class="btn btn-danger btn-sm" onclick="quickStatus('${encodedItem}', 'ABSENT')">❌ Falta</button>
          <button class="btn btn-tonal btn-sm" onclick="openLessonModal('${encodedItem}')">✏️ Editar / Colaboração</button>
        </div>
      </div>
    `;
  }

  function syncDateFromToday() {
    const val = document.getElementById('todayDatePicker').value || todayISO();
    calendarSelectedDate = val;
    renderHoje();
    renderCalendarWidget();
  }

  function renderHoje() {
    const dateISO = document.getElementById('todayDatePicker').value || todayISO();
    const tchFilter = document.getElementById('todayTeacherFilter').value || 'ALL';
    let list = getEventsForDate(dateISO);
    if (tchFilter !== 'ALL') {
      list = list.filter(ev => {
        const tid = ev.teacherId || (ev._entryType === 'CLASS' ? getRegularClass(ev.classId).teacherId : getStudent(ev.studentId).defaultTeacherId);
        return tid === tchFilter || ev.collabTeacherId === tchFilter;
      });
    }
    const pendingCount = list.filter(l => l.status === 'SCHEDULED').length;

    document.getElementById('dailySummaryBanner').innerHTML = `
      <div><strong>Resumo do Dia:</strong> ${list.length} aula(s)/turma(s) (${pendingCount} pendente(s)).</div>
      <span>🔔</span>
    `;

    const container = document.getElementById('todayLessonsList');
    if (list.length === 0) {
      container.innerHTML = `<div class="card" style="text-align:center; color:var(--on-surface-variant); padding:32px 16px;">Nenhuma aula individual ou turma para este filtro/data.</div>`;
      return;
    }

    container.innerHTML = list.map(l => renderLessonCardHTML(l)).join('');
  }

  function quickStatus(encodedLesson, newStatus) {
    const item = JSON.parse(decodeURIComponent(encodedLesson));
    item.status = newStatus;
    openLessonModal(encodeURIComponent(JSON.stringify(item)));
  }

  function checkLessonAvailabilityWarning() {
    const date = document.getElementById('editLessonDate').value;
    const time = document.getElementById('editLessonTime').value;
    const tchId = document.getElementById('editLessonTeacherId').value;
    const spcId = document.getElementById('editLessonSpaceId').value;
    const hasCollab = document.getElementById('editLessonHasCollab').checked;
    const collabTchId = hasCollab ? document.getElementById('editLessonCollabTeacherId').value : '';
    const ignoreId = document.getElementById('editLessonId').value || null;
    const box = document.getElementById('lessonAvailWarningBox');
    if (!date || !time) { box.style.display = 'none'; return; }
    const dow = new Date(date + 'T12:00:00').getDay();
    const warns = evaluateResourceWarnings(dow, time, tchId, spcId, date, ignoreId, collabTchId);
    if (warns.length > 0) {
      box.style.display = 'block';
      box.innerHTML = warns.join('<br>');
    } else {
      box.style.display = 'none';
    }
  }

  function openLessonModal(encodedLesson) {
    const l = JSON.parse(decodeURIComponent(encodedLesson));
    const stu = getStudent(l.studentId);
    document.getElementById('lessonModalTitle').textContent = `${stu.name} — Aula`;
    document.getElementById('editLessonId').value = l.id || '';
    document.getElementById('editLessonStudentId').value = l.studentId;
    document.getElementById('editLessonScheduleId').value = l.scheduleId || '';
    document.getElementById('editLessonPackageId').value = l.packageId || '';
    document.getElementById('editLessonDate').value = l.date;
    document.getElementById('editLessonTime').value = l.time;
    document.getElementById('editLessonTeacherId').innerHTML = buildTeacherOptionsHTML(l.teacherId || stu.defaultTeacherId);
    document.getElementById('editLessonSpaceId').innerHTML = buildSpaceOptionsHTML(l.spaceId || stu.defaultSpaceId);

    document.getElementById('editLessonHasCollab').checked = Boolean(l.collabTeacherId);
    document.getElementById('editLessonCollabTeacherId').innerHTML = buildTeacherOptionsHTML(l.collabTeacherId || (db.teachers[1]?.id || ''));
    document.getElementById('editLessonCollabPayType').value = l.collabPayType || 'PERCENT';
    document.getElementById('editLessonCollabPayValue').value = Number(l.collabPayValue || 50);

    document.getElementById('editLessonStatus').value = l.status;
    document.getElementById('editLessonBookingType').value = l.bookingType || (l.scheduleId ? 'FIXED' : 'ADHOC');
    document.getElementById('editLessonPrice').value = Number(l.price || (l.bookingType === 'ADHOC' ? stu.price : 0));
    document.getElementById('editLessonPaid').value = l.paid ? 'true' : 'false';
    document.getElementById('editLessonContent').value = l.content || '';
    document.getElementById('editLessonNotes').value = l.notes || '';
    document.getElementById('rescheduleNewDate').value = addDaysISO(l.date, 1);
    document.getElementById('btnDeleteLessonModal').style.display = l.id ? 'inline-flex' : 'none';

    activeLessonContentIds = new Set(l.contentIds || []);
    document.getElementById('lessonContentSearchInput').value = '';
    renderLessonContentSelector();

    toggleCollabBox('editLesson');
    toggleRescheduleFields();
    checkLessonAvailabilityWarning();
    document.getElementById('lessonModal').classList.add('open');
  }

  function toggleLessonContentSelection(contentId, checked) {
    if (checked) activeLessonContentIds.add(contentId);
    else activeLessonContentIds.delete(contentId);
  }

  function renderLessonContentSelector() {
    const selBox = document.getElementById('lessonStandardContentsSelector');
    if (db.contents.length === 0) {
      selBox.innerHTML = `<div style="font-size:0.78rem; color:var(--on-surface-variant); padding:6px;">Nenhum conteúdo padronizado cadastrado.</div>`;
      return;
    }

    const q = normalizeText(document.getElementById('lessonContentSearchInput').value.trim());
    const filtered = db.contents
      .filter(c => activeLessonContentIds.has(c.id) || !q || normalizeText(`${c.subject} ${c.topic} ${c.skill}`).includes(q))
      .sort((a, b) => {
        const aSel = activeLessonContentIds.has(a.id) ? 0 : 1;
        const bSel = activeLessonContentIds.has(b.id) ? 0 : 1;
        if (aSel !== bSel) return aSel - bSel;
        return a.subject.localeCompare(b.subject) || a.topic.localeCompare(b.topic);
      });

    if (filtered.length === 0) {
      selBox.innerHTML = `<div style="font-size:0.78rem; color:var(--on-surface-variant); padding:6px;">Nenhum conteúdo encontrado.</div>`;
      return;
    }

    selBox.innerHTML = filtered.map(c => {
      const isChecked = activeLessonContentIds.has(c.id);
      return `
        <label style="display:flex; align-items:flex-start; gap:8px; padding:6px 4px; border-bottom:1px solid #edf1f7; cursor:pointer; font-size:0.8rem; margin:0; background:${isChecked ? '#eef5ff' : 'transparent'};">
          <input type="checkbox" value="${c.id}" ${isChecked ? 'checked' : ''} onchange="toggleLessonContentSelection('${c.id}', this.checked)" style="margin-top:2px;" />
          <span><b>[${c.subject}] ${c.topic}:</b> <span style="color:var(--on-surface-variant);">${c.skill}</span></span>
        </label>
      `;
    }).join('');
  }

  function toggleRescheduleFields() {
    document.getElementById('rescheduleBox').style.display = document.getElementById('editLessonStatus').value === 'RESCHEDULED' ? 'grid' : 'none';
  }

  function saveLessonRecord() {
    const id = document.getElementById('editLessonId').value;
    const studentId = document.getElementById('editLessonStudentId').value;
    const scheduleId = document.getElementById('editLessonScheduleId').value || null;
    const packageId = document.getElementById('editLessonPackageId').value || null;
    const date = document.getElementById('editLessonDate').value;
    const time = document.getElementById('editLessonTime').value;
    const teacherId = document.getElementById('editLessonTeacherId').value;
    const spaceId = document.getElementById('editLessonSpaceId').value;
    const hasCollab = document.getElementById('editLessonHasCollab').checked;
    const collabTeacherId = hasCollab ? document.getElementById('editLessonCollabTeacherId').value : '';
    const collabPayType = document.getElementById('editLessonCollabPayType').value;
    const collabPayValue = hasCollab ? Number(document.getElementById('editLessonCollabPayValue').value || 0) : 0;

    const status = document.getElementById('editLessonStatus').value;
    const bookingType = document.getElementById('editLessonBookingType').value;
    const price = Number(document.getElementById('editLessonPrice').value || 0);
    const paid = document.getElementById('editLessonPaid').value === 'true';
    const content = document.getElementById('editLessonContent').value.trim();
    const notes = document.getElementById('editLessonNotes').value.trim();
    const contentIds = [...activeLessonContentIds];

    let savedLesson;
    if (id) {
      const idx = db.lessons.findIndex(x => x.id === id);
      if (idx >= 0) {
        db.lessons[idx] = {
          ...db.lessons[idx],
          date, time, teacherId, spaceId,
          collabTeacherId, collabPayType, collabPayValue,
          status, bookingType, price, paid, contentIds, content, notes
        };
        savedLesson = db.lessons[idx];
      }
    } else {
      savedLesson = {
        id: 'l_' + Date.now(),
        studentId,
        teacherId,
        collabTeacherId,
        collabPayType,
        collabPayValue,
        spaceId,
        scheduleId,
        packageId,
        bookingType,
        date,
        time,
        status,
        contentIds,
        content,
        notes,
        price,
        paid
      };
      db.lessons.push(savedLesson);
    }

    syncSingleLessonPayment(savedLesson);

    if (status === 'RESCHEDULED') {
      const newDate = document.getElementById('rescheduleNewDate').value;
      const newTime = document.getElementById('rescheduleNewTime').value;
      if (newDate && newTime) {
        db.lessons.push({
          id: 'l_' + (Date.now() + 1),
          studentId,
          teacherId,
          collabTeacherId,
          collabPayType,
          collabPayValue,
          spaceId,
          scheduleId: null,
          packageId,
          bookingType: packageId ? 'SCHEDULED' : 'ADHOC',
          date: newDate,
          time: newTime,
          status: 'SCHEDULED',
          contentIds,
          content: '',
          notes: `Remarcada do dia ${fmtDateBR(date)}`,
          price,
          paid
        });
      }
    }

    saveDB(true);
    closeModal('lessonModal');
    renderAll();
  }

  function deleteLessonFromModal() {
    const id = document.getElementById('editLessonId').value;
    if (!id) return;
    if (confirm('Excluir esta aula do histórico?')) {
      db.lessons = db.lessons.filter(l => l.id !== id);
      db.payments = db.payments.filter(p => p.lessonId !== id);
      saveDB(true);
      closeModal('lessonModal');
      renderAll();
    }
  }

  /* =========================================================
     9. CALENDÁRIO & ABA AGENDA
  ========================================================= */
  function setCalendarViewMode(mode, btnEl) {
    calendarViewMode = mode;
    document.querySelectorAll('#tab-agenda .sub-tab-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    renderCalendarWidget();
  }

  function selectCalendarDate(dateISO) {
    calendarSelectedDate = dateISO;
    document.getElementById('todayDatePicker').value = dateISO;
    renderCalendarWidget();
  }

  function goCalendarToday() {
    selectCalendarDate(todayISO());
  }

  function navigateCalendar(step) {
    if (!calendarSelectedDate) calendarSelectedDate = todayISO();
    if (calendarViewMode === 'DAY') {
      calendarSelectedDate = addDaysISO(calendarSelectedDate, step);
    } else if (calendarViewMode === 'WEEK') {
      calendarSelectedDate = addDaysISO(calendarSelectedDate, step * 7);
    } else {
      calendarSelectedDate = addMonthsISO(calendarSelectedDate, step);
    }
    document.getElementById('todayDatePicker').value = calendarSelectedDate;
    renderCalendarWidget();
  }

  function renderCalendarWidget() {
    if (!calendarSelectedDate) calendarSelectedDate = todayISO();
    const today = todayISO();
    const selObj = new Date(calendarSelectedDate + 'T12:00:00');
    const titleEl = document.getElementById('calPeriodTitle');
    const containerEl = document.getElementById('calendarViewContainer');
    const detailEl = document.getElementById('calendarSelectedDayDetail');

    if (calendarViewMode === 'DAY') {
      const dowName = DAYS_PT[selObj.getDay()];
      titleEl.textContent = `${dowName}, ${fmtDateBR(calendarSelectedDate)}`;
      const dayEvents = getEventsForDate(calendarSelectedDate);
      containerEl.innerHTML = dayEvents.length === 0
        ? `<div style="text-align:center; padding:22px 12px; color:var(--on-surface-variant); font-size:0.85rem;">Nenhuma aula ou turma neste dia.</div>`
        : dayEvents.map(l => renderLessonCardHTML(l)).join('');
      detailEl.innerHTML = '';
      return;
    }

    if (calendarViewMode === 'WEEK') {
      const startOfWeek = addDaysISO(calendarSelectedDate, -selObj.getDay());
      const endOfWeek = addDaysISO(startOfWeek, 6);
      titleEl.textContent = `${fmtDateBR(startOfWeek).slice(0, 5)} a ${fmtDateBR(endOfWeek).slice(0, 5)}`;

      let weekHtml = '';
      for (let i = 0; i < 7; i++) {
        const dISO = addDaysISO(startOfWeek, i);
        const dayEvents = getEventsForDate(dISO);
        const isSel = dISO === calendarSelectedDate;
        const isTod = dISO === today;
        weekHtml += `
          <div class="week-day-row ${isSel ? 'selected' : ''} ${isTod ? 'is-today' : ''}" onclick="selectCalendarDate('${dISO}')">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:0.86rem;">${DAYS_PT[i]} • ${fmtDateBR(dISO)} ${isTod ? '(Hoje)' : ''}</strong>
              <span class="badge ${dayEvents.length > 0 ? 'badge-scheduled' : 'badge-canceled'}">${dayEvents.length} aula(s)</span>
            </div>
            ${dayEvents.map(ev => {
              if (ev._entryType === 'CLASS') {
                const rc = getRegularClass(ev.classId);
                return `
                  <div class="week-lesson-chip" style="background:#f5f3ff; color:var(--purple);">
                    <span>🏫 <b>${ev.time}</b> — ${rc.name} ${ev.collabTeacherId ? '🤝' : ''}</span>
                    <span style="font-size:0.72rem;">${getTeacher(ev.teacherId || rc.teacherId).name}</span>
                  </div>
                `;
              }
              const stu = getStudent(ev.studentId);
              const icon = ev.status === 'COMPLETED' ? '✅' : (ev.status === 'ABSENT' ? '❌' : '⏰');
              return `
                <div class="week-lesson-chip">
                  <span>${icon} <b>${ev.time}</b> — ${stu.name} ${ev.collabTeacherId ? '🤝' : ''}</span>
                  <span style="font-size:0.72rem; color:var(--on-surface-variant);">${getTeacher(ev.teacherId || stu.defaultTeacherId).name}</span>
                </div>
              `;
            }).join('')}
          </div>
        `;
      }
      containerEl.innerHTML = weekHtml;
      renderSelectedDayDetailPanel(detailEl, calendarSelectedDate);
      return;
    }

    const year = selObj.getFullYear();
    const month = selObj.getMonth();
    const monthName = selObj.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    titleEl.textContent = monthName;

    const firstDayOfMonth = new Date(year, month, 1, 12, 0, 0);
    const startOffset = firstDayOfMonth.getDay();
    const gridStartISO = addDaysISO(firstDayOfMonth.toISOString().split('T')[0], -startOffset);

    let gridHtml = `<div class="cal-month-grid">`;
    gridHtml += DAYS_SHORT.map(d => `<div class="cal-dow-hdr">${d}</div>`).join('');

    for (let i = 0; i < 42; i++) {
      const dISO = addDaysISO(gridStartISO, i);
      const dObj = new Date(dISO + 'T12:00:00');
      const isOtherMonth = dObj.getMonth() !== month;
      const isTod = dISO === today;
      const isSel = dISO === calendarSelectedDate;
      const dayEvents = getEventsForDate(dISO);

      const dotsHtml = dayEvents.slice(0, 4).map(ev => {
        if (ev._entryType === 'CLASS') return `<span class="cal-dot cls"></span>`;
        const cls = ev.status === 'COMPLETED' ? 'done' : (ev.status === 'ABSENT' ? 'absent' : '');
        return `<span class="cal-dot ${cls}"></span>`;
      }).join('');

      gridHtml += `
        <div class="cal-day-cell ${isOtherMonth ? 'other-month' : ''} ${isTod ? 'is-today' : ''} ${isSel ? 'selected' : ''}" onclick="selectCalendarDate('${dISO}')">
          <div class="cal-day-num">${dObj.getDate()}</div>
          <div class="cal-dots">${dotsHtml}</div>
          ${dayEvents.length > 0 ? `<div class="cal-count-pill">${dayEvents.length}</div>` : '<div style="height:12px;"></div>'}
        </div>
      `;
    }
    gridHtml += `</div>`;
    containerEl.innerHTML = gridHtml;
    renderSelectedDayDetailPanel(detailEl, calendarSelectedDate);
  }

  function renderSelectedDayDetailPanel(detailEl, dateISO) {
    const dayEvents = getEventsForDate(dateISO);
    detailEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin:12px 0 8px;">
        <div class="section-title" style="margin:0;">Aulas de ${fmtDateBR(dateISO)} (${dayEvents.length})</div>
        <button class="btn btn-tonal btn-sm" onclick="openScheduleOrAdhocModal('ADHOC', null, '${dateISO}')">+ Agendar neste dia</button>
      </div>
      ${dayEvents.length === 0
        ? `<div class="card" style="padding:12px; font-size:0.82rem; color:var(--on-surface-variant);">Nenhuma aula agendada para ${fmtDateBR(dateISO)}.</div>`
        : dayEvents.map(l => renderLessonCardHTML(l)).join('')}
    `;
  }

  function renderAgenda() {
    renderCalendarWidget();

    const schEl = document.getElementById('recurringSchedulesList');
    if (db.schedules.length === 0) {
      schEl.innerHTML = `<div style="font-size:0.84rem; color:var(--on-surface-variant);">Nenhum horário fixo cadastrado.</div>`;
    } else {
      const sorted = [...db.schedules].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.time.localeCompare(b.time));
      schEl.innerHTML = sorted.map(s => {
        const stu = getStudent(s.studentId);
        const tch = getTeacher(s.teacherId || stu.defaultTeacherId);
        const spc = getSpace(s.spaceId || stu.defaultSpaceId);
        const pkg = getActivePackage(s.studentId);
        const vig = pkg && pkg.scheduleMode === 'FIXED'
          ? `Início: ${fmtDateBR(pkg.startDate)} (${pkg.billingType === 'PACKAGE' ? pkg.totalLessons + ' aulas' : 'Contínuo'})`
          : 'Sem pacote fixo ativo';
        return `
          <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px solid #eef1f6;">
            <div>
              <strong>${DAYS_PT[s.dayOfWeek]} às ${s.time}</strong> — ${stu.name}
              <div style="font-size:0.75rem; color:var(--on-surface-variant);">👨‍🏫 ${tch.name} • 📍 ${spc.name}</div>
              <div style="font-size:0.75rem; color:var(--primary); font-weight:600;">${vig}</div>
            </div>
            <button class="btn btn-danger btn-sm" onclick="deleteRecurringSchedule('${s.id}')">Excluir</button>
          </div>
        `;
      }).join('');
    }

    const stuFilter = document.getElementById('histStudentFilter').value;
    const stFilter = document.getElementById('histStatusFilter').value;
    const filtered = db.lessons
      .filter(l => (stuFilter === 'ALL' || l.studentId === stuFilter) && (stFilter === 'ALL' || l.status === stFilter))
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));

    const statusMap = {
      SCHEDULED: ['Agendada', 'badge-scheduled'],
      COMPLETED: ['Dada', 'badge-completed'],
      ABSENT: ['Falta', 'badge-absent'],
      RESCHEDULED: ['Remarcada', 'badge-rescheduled'],
      CANCELED: ['Cancelada', 'badge-canceled']
    };
    const typeTag = { FIXED: 'Fixo', SCHEDULED: 'Agendado', ADHOC: 'Avulso' };

    const histEl = document.getElementById('lessonsHistoryList');
    if (filtered.length === 0) {
      histEl.innerHTML = `<div class="card" style="font-size:0.84rem; color:var(--on-surface-variant);">Nenhuma aula encontrada no filtro.</div>`;
      return;
    }

    histEl.innerHTML = filtered.map(l => {
      const stu = getStudent(l.studentId);
      const tch = getTeacher(l.teacherId || stu.defaultTeacherId);
      const [stLabel, stClass] = statusMap[l.status] || statusMap.SCHEDULED;
      const encoded = encodeURIComponent(JSON.stringify(l));
      const isAdhoc = !l.packageId || l.bookingType === 'ADHOC';
      const finBadge = isAdhoc && Number(l.price) > 0
        ? `<span class="badge ${l.paid ? 'badge-completed' : 'badge-absent'}" style="margin-left:4px;">${l.paid ? 'Pago' : 'Em aberto'} • ${fmtBRL(l.price)}</span>`
        : '';
      const collabBadge = l.collabTeacherId
        ? `<div style="margin-top:4px;"><span class="badge badge-collab">${formatCollabRuleText(l)}</span></div>`
        : '';
      return `
        <div class="card" style="padding:12px 14px;">
          <div class="card-header" style="margin-bottom:4px;">
            <div>
              <div style="font-size:0.75rem; font-weight:700; color:var(--primary);">📅 ${fmtDateBR(l.date)} às ${l.time} • ${typeTag[l.bookingType] || 'Aula'}</div>
              <div class="card-title" style="font-size:0.95rem;">${stu.name} <span style="font-weight:400; font-size:0.78rem; color:var(--on-surface-variant);">(${tch.name})</span></div>
              ${collabBadge}
            </div>
            <div style="text-align:right;">
              <span class="badge ${stClass}">${stLabel}</span>
              ${finBadge}
            </div>
          </div>
          ${getLessonContentBadgesHTML(l)}
          ${l.content ? `<div class="card-sub" style="margin-top:4px;">📘 ${l.content}</div>` : ''}
          <div class="btn-group" style="margin-top:8px;">
            <button class="btn btn-tonal btn-sm" onclick="openLessonModal('${encoded}')">✏️ Editar Aula</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function openRecurringModal() {
    if (db.students.length === 0) return alert('Cadastre um aluno primeiro.');
    document.getElementById('schStudentId').innerHTML = db.students.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    const firstStu = db.students[0];
    document.getElementById('schTeacherId').innerHTML = buildTeacherOptionsHTML(firstStu?.defaultTeacherId);
    document.getElementById('schSpaceId').innerHTML = buildSpaceOptionsHTML(firstStu?.defaultSpaceId);
    document.getElementById('scheduleModal').classList.add('open');
  }

  function saveRecurringSchedule() {
    db.schedules.push({
      id: 'sch_' + Date.now(),
      studentId: document.getElementById('schStudentId').value,
      teacherId: document.getElementById('schTeacherId').value,
      spaceId: document.getElementById('schSpaceId').value,
      dayOfWeek: Number(document.getElementById('schDay').value),
      time: document.getElementById('schTime').value
    });
    saveDB(true);
    closeModal('scheduleModal');
    renderAll();
  }

  function deleteRecurringSchedule(id) {
    db.schedules = db.schedules.filter(s => s.id !== id);
    saveDB(true);
    renderAll();
  }

  function onAvStudentChange() {
    const stu = getStudent(document.getElementById('avStudentId').value);
    const bType = document.getElementById('avBookingType').value;
    if (stu.defaultTeacherId) document.getElementById('avTeacherId').value = stu.defaultTeacherId;
    if (stu.defaultSpaceId) document.getElementById('avSpaceId').value = stu.defaultSpaceId;
    document.getElementById('avPrice').value = Number(stu.price || (bType === 'ADHOC' ? 95 : 0));
    updateCollabPreview('av');
    checkAvAvailabilityWarning();
  }

  function checkAvAvailabilityWarning() {
    const date = document.getElementById('avDate').value;
    const time = document.getElementById('avTime').value;
    const tchId = document.getElementById('avTeacherId').value;
    const spcId = document.getElementById('avSpaceId').value;
    const hasCollab = document.getElementById('avHasCollab').checked;
    const collabTchId = hasCollab ? document.getElementById('avCollabTeacherId').value : '';
    const box = document.getElementById('avAvailWarningBox');
    if (!date || !time) { box.style.display = 'none'; return; }
    const dow = new Date(date + 'T12:00:00').getDay();
    const warns = evaluateResourceWarnings(dow, time, tchId, spcId, date, null, collabTchId);
    if (warns.length > 0) {
      box.style.display = 'block';
      box.innerHTML = warns.join('<br>');
    } else {
      box.style.display = 'none';
    }
  }

  function openScheduleOrAdhocModal(defaultType = 'SCHEDULED', preselectedStudentId = null, preselectedDate = null) {
    if (db.students.length === 0) return alert('Cadastre um aluno primeiro.');
    const sel = document.getElementById('avStudentId');
    sel.innerHTML = db.students.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    if (preselectedStudentId) sel.value = preselectedStudentId;
    const stu = getStudent(sel.value);
    document.getElementById('avTeacherId').innerHTML = buildTeacherOptionsHTML(stu.defaultTeacherId);
    document.getElementById('avSpaceId').innerHTML = buildSpaceOptionsHTML(stu.defaultSpaceId);
    document.getElementById('avBookingType').value = defaultType;
    document.getElementById('avPrice').value = Number(stu.price || 95);
    document.getElementById('avHasCollab').checked = false;
    document.getElementById('avCollabTeacherId').innerHTML = buildTeacherOptionsHTML(db.teachers[1]?.id || '');
    document.getElementById('avCollabPayType').value = 'PERCENT';
    document.getElementById('avCollabPayValue').value = '50';
    toggleCollabBox('av');
    document.getElementById('avDate').value = preselectedDate || document.getElementById('todayDatePicker').value || todayISO();
    checkAvAvailabilityWarning();
    document.getElementById('avulsaModal').classList.add('open');
  }

  function saveScheduledOrAdhocLesson() {
    const studentId = document.getElementById('avStudentId').value;
    const teacherId = document.getElementById('avTeacherId').value;
    const spaceId = document.getElementById('avSpaceId').value;
    const hasCollab = document.getElementById('avHasCollab').checked;
    const collabTeacherId = hasCollab ? document.getElementById('avCollabTeacherId').value : '';
    const collabPayType = document.getElementById('avCollabPayType').value;
    const collabPayValue = hasCollab ? Number(document.getElementById('avCollabPayValue').value || 0) : 0;

    const bookingType = document.getElementById('avBookingType').value;
    const date = document.getElementById('avDate').value;
    const time = document.getElementById('avTime').value;
    const enteredPrice = Number(document.getElementById('avPrice').value || 0);
    const stu = getStudent(studentId);
    const pkg = getActivePackage(studentId);
    const attachToPkg = bookingType === 'SCHEDULED' && pkg && pkg.billingType === 'PACKAGE';

    db.lessons.push({
      id: 'l_' + Date.now(),
      studentId,
      teacherId,
      collabTeacherId,
      collabPayType,
      collabPayValue,
      spaceId,
      scheduleId: null,
      packageId: attachToPkg ? pkg.id : null,
      bookingType,
      date,
      time,
      status: 'SCHEDULED',
      contentIds: [],
      content: '',
      notes: bookingType === 'ADHOC' ? 'Aula avulsa' : '',
      price: attachToPkg ? 0 : (enteredPrice || Number(stu.price)),
      paid: attachToPkg ? pkg.paid : false
    });

    calendarSelectedDate = date;
    saveDB(true);
    closeModal('avulsaModal');
    renderAll();
  }

  /* =========================================================
     10. ABA ALUNOS, MARCADORES DE PACOTE & RENOVAÇÃO
  ========================================================= */
  function renderPackageTrackerHTML(stu) {
    const pkg = getActivePackage(stu.id);
    if (!pkg) return '';

    const modeLabels = { FIXED: 'Fixo (Grade)', SCHEDULED: 'Agendado', ADHOC: 'Avulso' };
    const planLabels = { PACKAGE: `Pacote (${pkg.totalLessons} aulas)`, MONTHLY: 'Mensalidade', PER_LESSON: 'Por Aula' };

    if (pkg.billingType !== 'PACKAGE') {
      return `
        <div class="pkg-box">
          <div style="display:flex; justify-content:space-between; font-size:0.78rem; font-weight:700;">
            <span>Ciclo #${pkg.cycleNumber || 1} • ${planLabels[pkg.billingType]} (${modeLabels[pkg.scheduleMode]})</span>
            <span>Início: ${fmtDateBR(pkg.startDate)}</span>
          </div>
        </div>
      `;
    }

    const stats = getPackageStats(pkg);
    const total = Number(pkg.totalLessons) || 0;
    const slots = [];
    for (let i = 1; i <= total; i++) {
      if (i <= stats.completed) slots.push(`<span class="slot-chip slot-done">✅ #${i} Dada</span>`);
      else if (i <= stats.completed + stats.scheduled) slots.push(`<span class="slot-chip slot-booked">📅 #${i} Agendada</span>`);
      else slots.push(`<span class="slot-chip slot-open">⚪ #${i} Livre</span>`);
    }

    return `
      <div class="pkg-box">
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.78rem; font-weight:700; gap:6px;">
          <span>📦 Pacote #${pkg.cycleNumber || 1} • ${modeLabels[pkg.scheduleMode]}</span>
          <span>Início: ${fmtDateBR(pkg.startDate)}</span>
        </div>
        <div style="font-size:0.76rem; color:var(--on-surface-variant); margin-top:4px;">
          <b>${stats.completed}</b> dada(s) • <b>${stats.scheduled}</b> agendada(s) • <b>${stats.remainingToSchedule}</b> livre(s)
          ${stats.isFinished ? '<span style="color:var(--danger); font-weight:700;"> • CONCLUÍDO (Renovar)</span>' : ''}
        </div>
        <div class="pkg-slots">${slots.join('')}</div>
      </div>
    `;
  }

  function renderAlunos() {
    const el = document.getElementById('studentsList');
    if (db.students.length === 0) {
      el.innerHTML = `<div class="card">Nenhum aluno cadastrado.</div>`;
      return;
    }
    el.innerHTML = db.students.map(s => {
      const pkg = getActivePackage(s.id);
      const tch = getTeacher(s.defaultTeacherId);
      const spc = getSpace(s.defaultSpaceId);
      const canScheduleSlot = pkg && pkg.billingType === 'PACKAGE' && pkg.scheduleMode === 'SCHEDULED' && !getPackageStats(pkg).isFinished;
      const enrolledClasses = db.regularClasses.filter(rc => (rc.studentIds || []).includes(s.id));
      const classBadges = enrolledClasses.map(rc => `<span class="student-chip">🏫 ${rc.name}</span>`).join('');

      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${s.name} <span style="font-weight:400; font-size:0.8rem; color:var(--on-surface-variant);">(${s.grade || ''})</span></div>
              <div class="card-sub">👤 Resp.: ${s.guardian} • 📱 ${s.phone || 'Sem tel.'}</div>
              <div class="card-sub">📘 ${s.subjects} • 👨‍🏫 ${tch.name} • 📍 ${spc.name}</div>
            </div>
            <span class="badge badge-scheduled">${fmtBRL(pkg ? pkg.price : s.price)}</span>
          </div>

          ${classBadges ? `<div style="margin-top:6px;">${classBadges}</div>` : ''}
          ${renderPackageTrackerHTML(s)}

          <div class="btn-group">
            <button class="btn btn-primary btn-sm" onclick="openStudentDashboard('${s.id}')">📊 Dashboard & BI</button>
            ${canScheduleSlot ? `<button class="btn btn-tonal btn-sm" onclick="openScheduleOrAdhocModal('SCHEDULED', '${s.id}')">+ Agendar</button>` : ''}
            <button class="btn btn-success btn-sm" onclick="openRenewModal('${s.id}')">🔄 Renovar</button>
            <button class="btn btn-outline btn-sm" onclick="openStudentModal('${s.id}')">✏️</button>
            <button class="btn btn-danger btn-sm" onclick="deleteStudent('${s.id}')">🗑️</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function openStudentModal(id = null) {
    document.getElementById('stuId').value = id || '';
    document.getElementById('newStudentInitialPlanBox').style.display = id ? 'none' : 'block';
    if (id) {
      const s = getStudent(id);
      document.getElementById('studentModalTitle').textContent = 'Editar Dados do Aluno';
      document.getElementById('stuName').value = s.name;
      document.getElementById('stuGuardian').value = s.guardian;
      document.getElementById('stuPhone').value = s.phone;
      document.getElementById('stuSubjects').value = s.subjects;
      document.getElementById('stuGrade').value = s.grade;
      document.getElementById('stuDefaultTeacherId').innerHTML = buildTeacherOptionsHTML(s.defaultTeacherId);
      document.getElementById('stuDefaultSpaceId').innerHTML = buildSpaceOptionsHTML(s.defaultSpaceId);
    } else {
      document.getElementById('studentModalTitle').textContent = 'Novo Aluno';
      ['stuName', 'stuGuardian', 'stuPhone', 'stuSubjects', 'stuGrade'].forEach(f => document.getElementById(f).value = '');
      document.getElementById('stuDefaultTeacherId').innerHTML = buildTeacherOptionsHTML();
      document.getElementById('stuDefaultSpaceId').innerHTML = buildSpaceOptionsHTML();
      document.getElementById('stuBillingType').value = 'PACKAGE';
      document.getElementById('stuScheduleMode').value = 'FIXED';
      document.getElementById('stuStartDate').value = todayISO();
      document.getElementById('stuPrice').value = '600';
      document.getElementById('stuPackageSize').value = '8';
      togglePackageField();
    }
    document.getElementById('studentModal').classList.add('open');
  }

  function togglePackageField() {
    document.getElementById('stuPackageBox').style.display = document.getElementById('stuBillingType').value === 'PACKAGE' ? 'block' : 'none';
  }

  function saveStudent() {
    const id = document.getElementById('stuId').value;
    const name = document.getElementById('stuName').value.trim();
    if (!name) return alert('Informe o nome do aluno.');

    if (id) {
      const idx = db.students.findIndex(s => s.id === id);
      if (idx >= 0) {
        db.students[idx] = {
          ...db.students[idx],
          name,
          guardian: document.getElementById('stuGuardian').value.trim(),
          phone: document.getElementById('stuPhone').value.replace(/\D/g, ''),
          subjects: document.getElementById('stuSubjects').value.trim(),
          grade: document.getElementById('stuGrade').value.trim(),
          defaultTeacherId: document.getElementById('stuDefaultTeacherId').value,
          defaultSpaceId: document.getElementById('stuDefaultSpaceId').value
        };
      }
    } else {
      const newId = 's_' + Date.now();
      const billingType = document.getElementById('stuBillingType').value;
      const scheduleMode = document.getElementById('stuScheduleMode').value;
      const startDate = document.getElementById('stuStartDate').value || todayISO();
      const price = Number(document.getElementById('stuPrice').value || 0);
      const packageSize = Number(document.getElementById('stuPackageSize').value || 8);

      db.students.push({
        id: newId,
        name,
        guardian: document.getElementById('stuGuardian').value.trim(),
        phone: document.getElementById('stuPhone').value.replace(/\D/g, ''),
        subjects: document.getElementById('stuSubjects').value.trim(),
        grade: document.getElementById('stuGrade').value.trim(),
        defaultTeacherId: document.getElementById('stuDefaultTeacherId').value,
        defaultSpaceId: document.getElementById('stuDefaultSpaceId').value,
        billingType,
        scheduleMode,
        price,
        packageSize
      });

      db.packages.push({
        id: 'pkg_' + Date.now(),
        studentId: newId,
        cycleNumber: 1,
        billingType,
        scheduleMode,
        startDate,
        totalLessons: billingType === 'PACKAGE' ? packageSize : 0,
        price,
        paid: false
      });
    }

    saveDB(true);
    closeModal('studentModal');
    renderAll();
  }

  function deleteStudent(id) {
    if (confirm('Remover este aluno e seus horários?')) {
      db.students = db.students.filter(s => s.id !== id);
      db.schedules = db.schedules.filter(sc => sc.studentId !== id);
      db.regularClasses.forEach(rc => {
        rc.studentIds = (rc.studentIds || []).filter(sid => sid !== id);
      });
      saveDB(true);
      renderAll();
    }
  }

  function openRenewModal(studentId) {
    const stu = getStudent(studentId);
    const prevPkg = getActivePackage(studentId);
    document.getElementById('renewModalTitle').textContent = `Renovar Plano — ${stu.name}`;
    document.getElementById('renStudentId').value = studentId;
    document.getElementById('renBillingType').value = prevPkg ? prevPkg.billingType : stu.billingType;
    document.getElementById('renScheduleMode').value = prevPkg ? prevPkg.scheduleMode : (stu.scheduleMode || 'FIXED');
    document.getElementById('renStartDate').value = todayISO();
    document.getElementById('renTotalLessons').value = prevPkg && prevPkg.totalLessons ? prevPkg.totalLessons : (stu.packageSize || 8);
    document.getElementById('renPrice').value = prevPkg ? prevPkg.price : stu.price;
    document.getElementById('renMarkPaid').value = 'true';
    toggleRenewFields();
    document.getElementById('renewModal').classList.add('open');
  }

  function toggleRenewFields() {
    document.getElementById('renTotalLessonsBox').style.display = document.getElementById('renBillingType').value === 'PACKAGE' ? 'block' : 'none';
  }

  function confirmRenewal() {
    const studentId = document.getElementById('renStudentId').value;
    const billingType = document.getElementById('renBillingType').value;
    const scheduleMode = document.getElementById('renScheduleMode').value;
    const startDate = document.getElementById('renStartDate').value || todayISO();
    const totalLessons = billingType === 'PACKAGE' ? Number(document.getElementById('renTotalLessons').value || 8) : 0;
    const price = Number(document.getElementById('renPrice').value || 0);
    const paid = document.getElementById('renMarkPaid').value === 'true';

    const existingCount = db.packages.filter(p => p.studentId === studentId).length;
    const newPkgId = 'pkg_' + Date.now();

    db.packages.push({
      id: newPkgId,
      studentId,
      cycleNumber: existingCount + 1,
      billingType,
      scheduleMode,
      startDate,
      totalLessons,
      price,
      paid
    });

    const sIdx = db.students.findIndex(s => s.id === studentId);
    if (sIdx >= 0) {
      db.students[sIdx].billingType = billingType;
      db.students[sIdx].scheduleMode = scheduleMode;
      db.students[sIdx].price = price;
      if (totalLessons > 0) db.students[sIdx].packageSize = totalLessons;
    }

    if (paid && price > 0) {
      db.payments.push({
        id: 'p_' + Date.now(),
        studentId,
        packageId: newPkgId,
        amount: price,
        date: todayISO(),
        period: `Renovação Ciclo #${existingCount + 1} (${billingType === 'PACKAGE' ? totalLessons + ' aulas' : 'Plano'})`
      });
    }

    saveDB(true);
    closeModal('renewModal');
    renderAll();
  }

  /* =========================================================
     11. FINANCEIRO, HISTÓRICO DE PAGAMENTOS & PIX
  ========================================================= */
  function calculateStudentBalance(stu) {
    const pkg = getActivePackage(stu.id);
    const unpaidAdhoc = db.lessons
      .filter(l => l.studentId === stu.id && l.status === 'COMPLETED' && !l.paid && (!l.packageId || pkg?.billingType === 'PER_LESSON'))
      .reduce((acc, l) => acc + (Number(l.price) || Number(stu.price)), 0);

    let pkgDue = 0;
    let detail = '';
    if (pkg) {
      if (!pkg.paid && pkg.billingType !== 'PER_LESSON') pkgDue = Number(pkg.price);
      if (pkg.billingType === 'PACKAGE') {
        const stats = getPackageStats(pkg);
        detail = `Ciclo #${pkg.cycleNumber || 1}: ${stats.completed}/${pkg.totalLessons} dadas • ${pkg.paid ? 'Pago' : 'Em aberto'}`;
      } else if (pkg.billingType === 'MONTHLY') {
        detail = `Mensalidade (Início ${fmtDateBR(pkg.startDate)}) • ${pkg.paid ? 'Quitada' : 'Em aberto'}`;
      } else {
        detail = `Cobrança por aula avulsa`;
      }
    }
    return { due: unpaidAdhoc + pkgDue, detail };
  }

  function renderFinanceiro() {
    const currentMonth = todayISO().slice(0, 7);
    const receivedMonth = db.payments.filter(p => p.date.startsWith(currentMonth)).reduce((a, b) => a + Number(b.amount), 0);
    let totalPending = 0;

    const balancesHtml = db.students.map(stu => {
      const bal = calculateStudentBalance(stu);
      totalPending += bal.due;
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${stu.name}</div>
              <div class="card-sub">${bal.detail}</div>
            </div>
            <div style="font-weight:800; color:${bal.due > 0 ? 'var(--warning)' : 'var(--success)'};">${fmtBRL(bal.due)}</div>
          </div>
          <div class="btn-group">
            <button class="btn btn-whatsapp btn-sm" onclick="openBillingModal('${stu.id}', ${bal.due || stu.price})">📲 Cobrar Pix</button>
            <button class="btn btn-tonal btn-sm" onclick="quickRegisterPayment('${stu.id}', ${bal.due || stu.price})">✅ Dar Baixa</button>
            <button class="btn btn-success btn-sm" onclick="openRenewModal('${stu.id}')">🔄 Renovar</button>
          </div>
        </div>
      `;
    }).join('');

    document.getElementById('kpiReceived').textContent = fmtBRL(receivedMonth);
    document.getElementById('kpiPending').textContent = fmtBRL(totalPending);
    document.getElementById('studentBalancesList').innerHTML = balancesHtml || '<div class="card">Sem alunos.</div>';

    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const ym = d.toISOString().slice(0, 7);
      const lbl = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
      const sum = db.payments.filter(p => p.date.startsWith(ym)).reduce((a, b) => a + Number(b.amount), 0);
      months.push({ lbl, sum });
    }
    const maxVal = Math.max(...months.map(m => m.sum), 100);
    document.getElementById('revenueChart').innerHTML = months.map(m => `
      <div class="bar-col">
        <div class="bar-val">${m.sum > 0 ? 'R$' + Math.round(m.sum) : ''}</div>
        <div class="bar-fill" style="height:${Math.max(6, (m.sum / maxVal) * 85)}%;"></div>
        <div class="bar-lbl">${m.lbl}</div>
      </div>
    `).join('');

    const histEl = document.getElementById('paymentsHistoryList');
    const recent = [...db.payments].sort((a, b) => b.date.localeCompare(a.date));
    histEl.innerHTML = recent.length === 0
      ? '<div class="card">Nenhum pagamento registrado.</div>'
      : recent.map(p => {
          const stu = getStudent(p.studentId);
          return `
            <div class="card" style="padding:12px 16px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <div>
                <strong>${stu.name}</strong>
                <div class="card-sub">${fmtDateBR(p.date)} • ${p.period || 'Pagamento'}</div>
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                <span style="font-weight:700; color:var(--success);">+ ${fmtBRL(p.amount)}</span>
                <button class="btn btn-tonal btn-sm" onclick="openPaymentEditModal('${p.id}')">✏️</button>
              </div>
            </div>
          `;
        }).join('');
  }

  function openPaymentEditModal(payId) {
    const p = db.payments.find(x => x.id === payId);
    if (!p) return;
    document.getElementById('editPayId').value = p.id;
    const sel = document.getElementById('editPayStudentId');
    sel.innerHTML = db.students.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    sel.value = p.studentId;
    document.getElementById('editPayAmount').value = Number(p.amount);
    document.getElementById('editPayDate').value = p.date;
    document.getElementById('editPayPeriod').value = p.period || '';
    document.getElementById('paymentEditModal').classList.add('open');
  }

  function savePaymentEdit() {
    const id = document.getElementById('editPayId').value;
    const idx = db.payments.findIndex(x => x.id === id);
    if (idx >= 0) {
      db.payments[idx].studentId = document.getElementById('editPayStudentId').value;
      db.payments[idx].amount = Number(document.getElementById('editPayAmount').value || 0);
      db.payments[idx].date = document.getElementById('editPayDate').value;
      db.payments[idx].period = document.getElementById('editPayPeriod').value.trim();

      if (db.payments[idx].lessonId) {
        const lIdx = db.lessons.findIndex(l => l.id === db.payments[idx].lessonId);
        if (lIdx >= 0) {
          db.lessons[lIdx].price = db.payments[idx].amount;
          db.lessons[lIdx].date = db.payments[idx].date;
        }
      }
      saveDB(true);
      closeModal('paymentEditModal');
      renderAll();
    }
  }

  function deletePaymentEdit() {
    const id = document.getElementById('editPayId').value;
    const pay = db.payments.find(x => x.id === id);
    if (!pay) return;
    if (confirm('Excluir este registro de pagamento?')) {
      if (pay.lessonId) {
        const lIdx = db.lessons.findIndex(l => l.id === pay.lessonId);
        if (lIdx >= 0) db.lessons[lIdx].paid = false;
      }
      if (pay.packageId) {
        const pkgIdx = db.packages.findIndex(pk => pk.id === pay.packageId);
        if (pkgIdx >= 0) db.packages[pkgIdx].paid = false;
      }
      db.payments = db.payments.filter(x => x.id !== id);
      saveDB(true);
      closeModal('paymentEditModal');
      renderAll();
    }
  }

  function quickRegisterPayment(studentId, amount) {
    if (confirm(`Confirmar recebimento de ${fmtBRL(amount)} para ${getStudent(studentId).name}?`)) {
      markStudentPaid(studentId, amount, 'Pagamento Aulas / Ciclo');
    }
  }

  function markStudentPaid(studentId, amount, period) {
    const pkg = getActivePackage(studentId);
    db.payments.push({
      id: 'p_' + Date.now(),
      studentId,
      packageId: pkg ? pkg.id : null,
      amount: Number(amount),
      date: todayISO(),
      period
    });
    if (pkg && !pkg.paid && pkg.billingType !== 'PER_LESSON') {
      pkg.paid = true;
    }
    db.lessons.forEach(l => {
      if (l.studentId === studentId && !l.paid) l.paid = true;
    });
    saveDB(true);
    renderAll();
  }

  /* --- GERADOR PIX EMV --- */
  function crc16CCITT(str) {
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
      }
    }
    return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
  }

  function emvField(id, val) {
    return id + String(val.length).padStart(2, '0') + val;
  }

  function generatePixPayload(pixKey, merchantName, merchantCity, amount, txId = 'AULAS01') {
    const cleanName = (merchantName || 'ESCOLA').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 25).toUpperCase() || 'ESCOLA';
    const cleanCity = (merchantCity || 'CURITIBA').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 15).toUpperCase() || 'CURITIBA';
    const amtStr = Number(amount || 0).toFixed(2);
    const gui = emvField('00', 'br.gov.bcb.pix');
    const key = emvField('01', pixKey.trim());
    const merchantAccount = emvField('26', gui + key);
    const addData = emvField('62', emvField('05', txId));

    let payload = emvField('00', '01') + merchantAccount + emvField('52', '0000') + emvField('53', '986');
    if (Number(amount) > 0) payload += emvField('54', amtStr);
    payload += emvField('58', 'BR') + emvField('59', cleanName) + emvField('60', cleanCity) + addData + '6304';
    return payload + crc16CCITT(payload);
  }

  function drawPseudoQrMatrix(canvas, payload) {
    const ctx = canvas.getContext('2d');
    const size = 25;
    const cell = canvas.width / size;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000000';

    const drawFinder = (ox, oy) => {
      ctx.fillRect(ox * cell, oy * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect((ox + 1) * cell, (oy + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = '#000000';
      ctx.fillRect((ox + 2) * cell, (oy + 2) * cell, 3 * cell, 3 * cell);
    };
    drawFinder(0, 0); drawFinder(size - 7, 0); drawFinder(0, size - 7);

    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) hash = Math.imul(hash ^ payload.charCodeAt(i), 16777619);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if ((r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8)) continue;
        hash = Math.imul(hash ^ (r * 31 + c), 1103515245) + 12345;
        if ((hash >>> 16) & 1) ctx.fillRect(c * cell, r * cell, cell, cell);
      }
    }
  }

  function openBillingModal(studentId, defaultAmount) {
    const stu = getStudent(studentId);
    const pkg = getActivePackage(studentId);
    document.getElementById('billStudentId').value = studentId;
    document.getElementById('billAmount').value = Number(defaultAmount || stu.price).toFixed(2);
    document.getElementById('billPeriod').value = pkg ? `Ciclo #${pkg.cycleNumber || 1} (Início ${fmtDateBR(pkg.startDate)})` : new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    updatePixPreview();
    document.getElementById('billingModal').classList.add('open');
  }

  function updatePixPreview() {
    const stu = getStudent(document.getElementById('billStudentId').value);
    const amount = document.getElementById('billAmount').value;
    const period = document.getElementById('billPeriod').value;
    const payload = generatePixPayload(db.settings.pixKey, db.settings.profName, db.settings.city, amount);
    document.getElementById('pixPayloadText').textContent = payload;
    drawPseudoQrMatrix(document.getElementById('pixQrCanvas'), payload);

    const msg = db.settings.billingTemplate
      .replace('{responsavel}', stu.guardian || 'Responsável')
      .replace('{aluno}', stu.name)
      .replace('{valor}', Number(amount).toFixed(2).replace('.', ','))
      .replace('{periodo}', period)
      .replace('{pix}', payload);
    document.getElementById('billMessagePreview').value = msg;
  }

  function copyPixCode() {
    navigator.clipboard.writeText(document.getElementById('pixPayloadText').textContent);
    alert('Código Pix Copia e Cola copiado!');
  }

  function sendBillingWhatsApp() {
    const stu = getStudent(document.getElementById('billStudentId').value);
    const phone = (stu.phone || '').replace(/\D/g, '');
    const fullPhone = phone.startsWith('55') ? phone : '55' + phone;
    window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(document.getElementById('billMessagePreview').value)}`, '_blank');
  }

  function registerPaymentFromBilling() {
    markStudentPaid(document.getElementById('billStudentId').value, document.getElementById('billAmount').value, document.getElementById('billPeriod').value);
    closeModal('billingModal');
  }

  /* =========================================================
     12. CENTRAL DE RELATÓRIOS (ALUNO, PROFESSOR + COLABORAÇÃO, DISCIPLINA, FINANCEIRO, OCUPAÇÃO)
  ========================================================= */
  let currentReportWhatsAppText = '';

  function onReportTypeChange() {
    const repType = document.getElementById('repTypeSelect').value;
    const box = document.getElementById('repEntityFilterBox');
    const lbl = document.getElementById('repEntityFilterLabel');
    const sel = document.getElementById('repEntitySelect');
    const prev = sel.value;

    if (repType === 'STUDENT_DIDACTIC') {
      box.style.display = 'block';
      lbl.textContent = 'Selecione o Aluno';
      sel.innerHTML = db.students.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    } else if (repType === 'TEACHER') {
      box.style.display = 'block';
      lbl.textContent = 'Filtrar Professor';
      sel.innerHTML = `<option value="ALL">Todos os Professores</option>` + db.teachers.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
    } else if (repType === 'SUBJECT') {
      box.style.display = 'block';
      lbl.textContent = 'Filtrar Disciplina';
      const subs = [...new Set(db.contents.map(c => c.subject).filter(Boolean))].sort();
      sel.innerHTML = `<option value="ALL">Todas as Disciplinas</option>` + subs.map(s => `<option value="${s}">${s}</option>`).join('');
    } else {
      box.style.display = 'none';
    }
    if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
    generateReportPreview();
  }

  function generateReportPreview() {
    const repType = document.getElementById('repTypeSelect').value;
    const entityId = document.getElementById('repEntitySelect').value;
    const start = document.getElementById('repStartDate').value;
    const end = document.getElementById('repEndDate').value;

    if (repType === 'STUDENT_DIDACTIC') renderStudentDidacticReport(entityId, start, end);
    else if (repType === 'TEACHER') renderTeacherReport(entityId, start, end);
    else if (repType === 'SUBJECT') renderSubjectReport(entityId, start, end);
    else if (repType === 'FINANCIAL') renderFinancialReport(start, end);
    else if (repType === 'OCCUPANCY') renderOccupancyReport(start, end);
  }

  /* 1) RELATÓRIO DIDÁTICO POR ALUNO */
  function renderStudentDidacticReport(studentId, start, end) {
    const stu = getStudent(studentId);
    const pkg = getActivePackage(studentId);
    const indivLessons = db.lessons
      .filter(l => l.studentId === studentId && l.date >= start && l.date <= end)
      .sort((a, b) => a.date.localeCompare(b.date));

    const classLessons = db.classSessions
      .filter(cs => cs.date >= start && cs.date <= end && (cs.presentStudentIds || []).includes(studentId))
      .sort((a, b) => a.date.localeCompare(b.date));

    const dados = indivLessons.filter(l => l.status === 'COMPLETED').length + classLessons.length;
    const faltas = indivLessons.filter(l => l.status === 'ABSENT').length;

    const evals = db.evaluations
      .filter(e => e.studentId === studentId && e.level > 0)
      .map(e => {
        const c = getContentById(e.contentId);
        return c ? { topic: c.topic, subject: c.subject, level: e.level } : null;
      })
      .filter(Boolean);

    const evalsHtml = evals.length > 0
      ? `<div style="margin-top:10px; padding:10px; background:#f8fafd; border-radius:10px; border:1px solid #e3e8f2;">
          <div style="font-weight:700; font-size:0.82rem; color:var(--primary); margin-bottom:4px;">🎯 Evolução por Conteúdo (Escala 1 a 5)</div>
          ${evals.map(ev => `<div style="font-size:0.8rem; display:flex; justify-content:space-between; padding:2px 0;"><span>• [${ev.subject}] ${ev.topic}</span><b>${LEVEL_LABELS[ev.level]}</b></div>`).join('')}
        </div>`
      : '';

    const indivHtml = indivLessons.map(l => {
      const st = { COMPLETED: '✅ Dada', ABSENT: '❌ Falta', RESCHEDULED: '🔄 Remarcada', SCHEDULED: '📅 Agendada', CANCELED: '🚫 Cancelada' }[l.status];
      const fullContent = getLessonFullContentText(l);
      const collabInfo = l.collabTeacherId ? ` + 🤝 ${getTeacher(l.collabTeacherId).name}` : '';
      return `
        <div style="border-bottom:1px solid #edf0f5; padding:8px 0; font-size:0.84rem;">
          <strong>${fmtDateBR(l.date)} (${l.time})</strong> — ${st} <span style="color:var(--on-surface-variant);">(${getTeacher(l.teacherId).name}${collabInfo})</span><br>
          ${fullContent ? `📘 <i>${fullContent}</i><br>` : ''}
          ${l.notes ? `💬 ${l.notes}` : ''}
        </div>
      `;
    }).join('');

    const classHtml = classLessons.map(cs => {
      const rc = getRegularClass(cs.classId);
      const fullContent = getLessonFullContentText(cs);
      return `
        <div style="border-bottom:1px solid #edf0f5; padding:8px 0; font-size:0.84rem;">
          <strong>${fmtDateBR(cs.date)} (${cs.time})</strong> — 🏫 Turma: <b>${rc.name}</b><br>
          ${fullContent ? `📘 <i>${fullContent}</i>` : ''}
        </div>
      `;
    }).join('');

    document.getElementById('reportPreviewArea').innerHTML = `
      <div style="border-bottom:2px solid var(--primary); padding-bottom:10px; margin-bottom:12px;">
        <div style="font-size:0.75rem; color:var(--primary); font-weight:700;">RELATÓRIO DIDÁTICO DE ACOMPANHAMENTO</div>
        <h2 style="font-size:1.15rem;">${stu.name}</h2>
        <div style="font-size:0.8rem; color:var(--on-surface-variant);">Período: ${fmtDateBR(start)} a ${fmtDateBR(end)} • ${db.settings.profName}</div>
      </div>
      <div style="display:flex; gap:12px; margin-bottom:10px; font-size:0.85rem;">
        <span>✅ <strong>${dados}</strong> Aula(s) Concluída(s)</span>
        <span>❌ <strong>${faltas}</strong> Falta(s)</span>
      </div>
      ${pkg ? `<div style="font-size:0.8rem; background:#f0f4fc; padding:8px 10px; border-radius:8px; margin-bottom:10px;">📦 Ciclo #${pkg.cycleNumber || 1} (Início: ${fmtDateBR(pkg.startDate)})</div>` : ''}
      ${evalsHtml}
      <div style="margin-top:12px;">
        <div style="font-weight:700; font-size:0.82rem; color:var(--on-surface-variant); margin-bottom:4px;">DETALHAMENTO DAS AULAS</div>
        ${indivHtml || classHtml ? indivHtml + classHtml : 'Nenhuma aula registrada no período.'}
      </div>
    `;

    const evalLines = evals.length > 0 ? '\n*Nível de Domínio:*\n' + evals.map(ev => `• ${ev.topic}: ${LEVEL_LABELS[ev.level]}`).join('\n') : '';
    const lessonLines = indivLessons.map(l => `• ${fmtDateBR(l.date)}: ${getLessonFullContentText(l) || l.status}`).join('\n');
    const classLines = classLessons.map(cs => `• ${fmtDateBR(cs.date)} [Turma ${getRegularClass(cs.classId).name}]: ${getLessonFullContentText(cs) || 'Participação em turma'}`).join('\n');
    currentReportWhatsAppText = `*Relatório de Aulas — ${stu.name}*\nPeríodo: ${fmtDateBR(start)} a ${fmtDateBR(end)}\n✅ Aulas dadas: ${dados} | ❌ Faltas: ${faltas}${evalLines}\n\n*Conteúdos Trabalhados:*\n${lessonLines}${classLines ? '\n' + classLines : ''}`;
  }

  /* 2) RELATÓRIO POR PROFESSOR (TITULAR + COLABORAÇÃO & REPASSES) */
  function renderTeacherReport(teacherFilter, start, end) {
    const teachersToShow = teacherFilter === 'ALL' ? db.teachers : db.teachers.filter(t => t.id === teacherFilter);

    let rowsHtml = '';
    let waLines = [];
    let grandTotalHours = 0;
    let grandTotalPay = 0;

    teachersToShow.forEach(t => {
      // Aulas onde é TITULAR
      const indivTitular = db.lessons.filter(l => l.date >= start && l.date <= end && l.status === 'COMPLETED' && (l.teacherId || getStudent(l.studentId).defaultTeacherId) === t.id);
      const classTitular = db.classSessions.filter(cs => cs.date >= start && cs.date <= end && cs.status === 'COMPLETED' && (cs.teacherId || getRegularClass(cs.classId).teacherId) === t.id);
      const titularCount = indivTitular.length + classTitular.length;
      const titularPay = titularCount * Number(t.hourlyRate || 0);

      // Aulas onde é COLABORADOR
      const indivCollab = db.lessons.filter(l => l.date >= start && l.date <= end && l.status === 'COMPLETED' && l.collabTeacherId === t.id);
      const classCollab = db.classSessions.filter(cs => cs.date >= start && cs.date <= end && cs.status === 'COMPLETED' && cs.collabTeacherId === t.id);
      const collabCount = indivCollab.length + classCollab.length;
      const collabPay = [...indivCollab, ...classCollab].reduce((acc, item) => acc + calculateCollaboratorPay(item), 0);

      const totalHours = titularCount + collabCount;
      const totalPay = titularPay + collabPay;
      grandTotalHours += totalHours;
      grandTotalPay += totalPay;

      const collabDetailList = [...indivCollab, ...classCollab].map(item => {
        const label = item.studentId ? getStudent(item.studentId).name : getRegularClass(item.classId).name;
        const pay = calculateCollaboratorPay(item);
        const rule = item.collabPayType === 'FIXED' ? `Fixo` : `${item.collabPayValue}%`;
        return `<div style="font-size:0.74rem; color:var(--amber);">🤝 ${fmtDateBR(item.date)} — ${label} (${rule}: <b>${fmtBRL(pay)}</b>)</div>`;
      }).join('');

      rowsHtml += `
        <tr>
          <td>
            <b>${t.name}</b><br>
            <span style="font-size:0.72rem; color:var(--on-surface-variant);">${t.subjects}</span>
            ${collabDetailList}
          </td>
          <td>
            <div>👨‍🏫 Titular: <b>${titularCount}</b> (${fmtBRL(titularPay)})</div>
            <div>🤝 Colab.: <b>${collabCount}</b> (${fmtBRL(collabPay)})</div>
          </td>
          <td><b>${totalHours}h</b></td>
          <td><b style="color:var(--success);">${fmtBRL(totalPay)}</b></td>
        </tr>
      `;
      waLines.push(`• *${t.name}*: Titular ${titularCount}x (${fmtBRL(titularPay)}) + Colab. ${collabCount}x (${fmtBRL(collabPay)}) = *${fmtBRL(totalPay)}*`);
    });

    document.getElementById('reportPreviewArea').innerHTML = `
      <div style="border-bottom:2px solid var(--teal); padding-bottom:10px; margin-bottom:12px;">
        <div style="font-size:0.75rem; color:var(--teal); font-weight:700;">RELATÓRIO DE PRODUÇÃO DOCENTE, COLABORAÇÃO & REPASSES</div>
        <h2 style="font-size:1.15rem;">Desempenho por Professor</h2>
        <div style="font-size:0.8rem; color:var(--on-surface-variant);">Período: ${fmtDateBR(start)} a ${fmtDateBR(end)}</div>
      </div>
      <div class="kpi-grid">
        <div class="kpi-box"><div class="kpi-label">PARTICIPAÇÕES CONCLUÍDAS</div><div class="kpi-val" style="color:var(--teal);">${grandTotalHours}</div></div>
        <div class="kpi-box"><div class="kpi-label">REPASSE TOTAL (TITULAR + COLAB.)</div><div class="kpi-val" style="color:var(--success);">${fmtBRL(grandTotalPay)}</div></div>
      </div>
      <table class="rep-table">
        <thead><tr><th>Professor</th><th>Detalhamento</th><th>Total</th><th>Repasse</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;

    currentReportWhatsAppText = `*Relatório por Professor (Titular + Colaboração)*\nPeríodo: ${fmtDateBR(start)} a ${fmtDateBR(end)}\nTotal Participações: ${grandTotalHours} | Repasse Total: ${fmtBRL(grandTotalPay)}\n\n${waLines.join('\n')}`;
  }

  /* 3) RELATÓRIO POR DISCIPLINA */
  function renderSubjectReport(subjectFilter, start, end) {
    const contentsTarget = subjectFilter === 'ALL' ? db.contents : db.contents.filter(c => c.subject === subjectFilter);
    const completedIndiv = db.lessons.filter(l => l.date >= start && l.date <= end && l.status === 'COMPLETED');
    const completedClass = db.classSessions.filter(cs => cs.date >= start && cs.date <= end && cs.status === 'COMPLETED');

    const stats = contentsTarget.map(c => {
      const indivCount = completedIndiv.filter(l => (l.contentIds || []).includes(c.id)).length;
      const classCount = completedClass.filter(cs => (cs.contentIds || []).includes(c.id)).length;
      const evals = db.evaluations.filter(e => e.contentId === c.id && e.level > 0);
      const avg = evals.length > 0 ? (evals.reduce((a, b) => a + b.level, 0) / evals.length).toFixed(1) : '—';
      return { ...c, totalUses: indivCount + classCount, avg };
    }).sort((a, b) => b.totalUses - a.totalUses);

    document.getElementById('reportPreviewArea').innerHTML = `
      <div style="border-bottom:2px solid var(--primary); padding-bottom:10px; margin-bottom:12px;">
        <div style="font-size:0.75rem; color:var(--primary); font-weight:700;">RELATÓRIO PEDAGÓGICO POR DISCIPLINA</div>
        <h2 style="font-size:1.15rem;">${subjectFilter === 'ALL' ? 'Todas as Disciplinas' : subjectFilter}</h2>
        <div style="font-size:0.8rem; color:var(--on-surface-variant);">Período: ${fmtDateBR(start)} a ${fmtDateBR(end)}</div>
      </div>
      <table class="rep-table">
        <thead><tr><th>Disciplina / Assunto</th><th>Aulas Aplicadas</th><th>Média BI</th></tr></thead>
        <tbody>
          ${stats.map(s => `
            <tr>
              <td><span class="badge badge-scheduled">${s.subject}</span> <b>${s.topic}</b><br><span style="font-size:0.72rem; color:var(--on-surface-variant);">${s.skill}</span></td>
              <td><b>${s.totalUses}</b></td>
              <td><b>${s.avg} / 5.0</b></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    currentReportWhatsAppText = `*Relatório por Disciplina (${subjectFilter})*\nPeríodo: ${fmtDateBR(start)} a ${fmtDateBR(end)}\n\n` +
      stats.map(s => `• [${s.subject}] ${s.topic}: ${s.totalUses} aula(s) | Média BI: ${s.avg}`).join('\n');
  }

  /* 4) RELATÓRIO FINANCEIRO CONSOLIDADO */
  function renderFinancialReport(start, end) {
    const periodPayments = db.payments.filter(p => p.date >= start && p.date <= end).sort((a, b) => b.date.localeCompare(a.date));
    const totalReceived = periodPayments.reduce((a, b) => a + Number(b.amount), 0);
    let totalPending = 0;
    const pendingList = [];
    db.students.forEach(s => {
      const bal = calculateStudentBalance(s);
      if (bal.due > 0) {
        totalPending += bal.due;
        pendingList.push({ name: s.name, due: bal.due, detail: bal.detail });
      }
    });

    document.getElementById('reportPreviewArea').innerHTML = `
      <div style="border-bottom:2px solid var(--success); padding-bottom:10px; margin-bottom:12px;">
        <div style="font-size:0.75rem; color:var(--success); font-weight:700;">RELATÓRIO FINANCEIRO CONSOLIDADO</div>
        <h2 style="font-size:1.15rem;">Fluxo de Receitas & Pendências</h2>
        <div style="font-size:0.8rem; color:var(--on-surface-variant);">Período: ${fmtDateBR(start)} a ${fmtDateBR(end)}</div>
      </div>
      <div class="kpi-grid">
        <div class="kpi-box"><div class="kpi-label">RECEBIDO NO PERÍODO</div><div class="kpi-val" style="color:var(--success);">${fmtBRL(totalReceived)}</div></div>
        <div class="kpi-box"><div class="kpi-label">PENDENTE ATUAL</div><div class="kpi-val" style="color:var(--warning);">${fmtBRL(totalPending)}</div></div>
      </div>
      <div style="font-weight:700; font-size:0.82rem; margin:10px 0 4px;">Entradas Confirmadas (${periodPayments.length})</div>
      <table class="rep-table">
        <thead><tr><th>Data</th><th>Aluno</th><th>Referência</th><th>Valor</th></tr></thead>
        <tbody>
          ${periodPayments.length === 0 ? '<tr><td colspan="4">Nenhum recebimento no período.</td></tr>' : periodPayments.map(p => `
            <tr><td>${fmtDateBR(p.date)}</td><td><b>${getStudent(p.studentId).name}</b></td><td>${p.period || '-'}</td><td style="color:var(--success); font-weight:700;">${fmtBRL(p.amount)}</td></tr>
          `).join('')}
        </tbody>
      </table>
      ${pendingList.length > 0 ? `
        <div style="font-weight:700; font-size:0.82rem; margin:14px 0 4px; color:var(--warning);">Saldos em Aberto</div>
        <table class="rep-table">
          <thead><tr><th>Aluno</th><th>Situação</th><th>Valor</th></tr></thead>
          <tbody>
            ${pendingList.map(x => `<tr><td><b>${x.name}</b></td><td>${x.detail}</td><td style="color:var(--warning); font-weight:700;">${fmtBRL(x.due)}</td></tr>`).join('')}
          </tbody>
        </table>
      ` : ''}
    `;

    currentReportWhatsAppText = `*Relatório Financeiro Consolidado*\nPeríodo: ${fmtDateBR(start)} a ${fmtDateBR(end)}\n✅ Recebido: ${fmtBRL(totalReceived)}\n⏳ Em aberto: ${fmtBRL(totalPending)}`;
  }

  /* 5) RELATÓRIO DE OCUPAÇÃO E VACÂNCIA (ESPAÇOS & PROFESSORES) */
  function renderOccupancyReport(start, end) {
    const startObj = new Date(start + 'T12:00:00');
    const endObj = new Date(end + 'T12:00:00');
    const diffDays = Math.max(1, Math.round((endObj - startObj) / 86400000) + 1);
    const weeksFactor = diffDays / 7;

    const allEvents = [];
    for (let i = 0; i < diffDays; i++) {
      const dISO = addDaysISO(start, i);
      getEventsForDate(dISO).filter(ev => ev.status !== 'CANCELED' && ev.status !== 'RESCHEDULED').forEach(ev => allEvents.push(ev));
    }

    const spaceStats = db.spaces.map(sp => {
      const capHours = Math.max(1, calcWeeklyAvailableHours(sp.availability) * weeksFactor);
      const usedHours = allEvents.filter(ev => (ev.spaceId || getStudent(ev.studentId)?.defaultSpaceId) === sp.id).length;
      const occPct = Math.min(100, Math.round((usedHours / capHours) * 100));
      const vacPct = Math.max(0, 100 - occPct);
      return { name: sp.name, type: sp.type, capHours: capHours.toFixed(1), usedHours, occPct, vacPct };
    });

    const teacherStats = db.teachers.map(t => {
      const capHours = Math.max(1, calcWeeklyAvailableHours(t.availability) * weeksFactor);
      const usedHours = allEvents.filter(ev => {
        const tid = ev.teacherId || (ev._entryType === 'CLASS' ? getRegularClass(ev.classId).teacherId : getStudent(ev.studentId)?.defaultTeacherId);
        return tid === t.id || ev.collabTeacherId === t.id;
      }).length;
      const occPct = Math.min(100, Math.round((usedHours / capHours) * 100));
      const vacPct = Math.max(0, 100 - occPct);
      return { name: t.name, capHours: capHours.toFixed(1), usedHours, occPct, vacPct };
    });

    document.getElementById('reportPreviewArea').innerHTML = `
      <div style="border-bottom:2px solid var(--teal); padding-bottom:10px; margin-bottom:12px;">
        <div style="font-size:0.75rem; color:var(--teal); font-weight:700;">RELATÓRIO DE CAPACIDADE, OCUPAÇÃO E VACÂNCIA</div>
        <h2 style="font-size:1.15rem;">Aproveitamento de Espaços & Docentes</h2>
        <div style="font-size:0.8rem; color:var(--on-surface-variant);">Período: ${fmtDateBR(start)} a ${fmtDateBR(end)} (${diffDays} dia(s))</div>
      </div>

      <div style="font-weight:700; font-size:0.84rem; margin:10px 0 6px;">🏢 Ocupação dos Espaços / Salas</div>
      ${spaceStats.map(s => `
        <div style="margin-bottom:12px; padding:10px; background:#f8fafd; border-radius:10px; border:1px solid #e3e8f2;">
          <div style="display:flex; justify-content:space-between; font-size:0.82rem;">
            <strong>${s.name}</strong>
            <span>Ocupação: <b style="color:var(--primary);">${s.occPct}%</b> | Vacância: <b style="color:var(--warning);">${s.vacPct}%</b></span>
          </div>
          <div class="occ-bar-bg"><div class="occ-bar-fill" style="width:${s.occPct}%;"></div></div>
          <div style="font-size:0.74rem; color:var(--on-surface-variant);">${s.usedHours}h ocupadas de ${s.capHours}h disponíveis no período</div>
        </div>
      `).join('')}

      <div style="font-weight:700; font-size:0.84rem; margin:14px 0 6px;">👨‍🏫 Ocupação da Disponibilidade dos Professores</div>
      ${teacherStats.map(t => `
        <div style="margin-bottom:12px; padding:10px; background:#f8fafd; border-radius:10px; border:1px solid #e3e8f2;">
          <div style="display:flex; justify-content:space-between; font-size:0.82rem;">
            <strong>${t.name}</strong>
            <span>Ocupação: <b style="color:var(--teal);">${t.occPct}%</b> | Vacância: <b style="color:var(--warning);">${t.vacPct}%</b></span>
          </div>
          <div class="occ-bar-bg"><div class="occ-bar-fill" style="width:${t.occPct}%; background:var(--teal);"></div></div>
          <div style="font-size:0.74rem; color:var(--on-surface-variant);">${t.usedHours}h alocadas de ${t.capHours}h disponíveis no período</div>
        </div>
      `).join('')}
    `;

    currentReportWhatsAppText = `*Relatório de Ocupação e Vacância*\nPeríodo: ${fmtDateBR(start)} a ${fmtDateBR(end)}\n\n*Espaços:*\n` +
      spaceStats.map(s => `• ${s.name}: Ocupação ${s.occPct}% | Vacância ${s.vacPct}% (${s.usedHours}/${s.capHours}h)`).join('\n') +
      `\n\n*Professores:*\n` +
      teacherStats.map(t => `• ${t.name}: Ocupação ${t.occPct}% | Vacância ${t.vacPct}% (${t.usedHours}/${t.capHours}h)`).join('\n');
  }

  function sendReportWhatsApp() {
    const repType = document.getElementById('repTypeSelect').value;
    if (repType === 'STUDENT_DIDACTIC') {
      const stu = getStudent(document.getElementById('repEntitySelect').value);
      const phone = (stu.phone || '').replace(/\D/g, '');
      const fullPhone = phone.startsWith('55') ? phone : '55' + phone;
      window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(currentReportWhatsAppText)}`, '_blank');
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(currentReportWhatsAppText)}`, '_blank');
    }
  }

  /* =========================================================
     13. CONFIGURAÇÕES
  ========================================================= */
  function loadSettingsUI() {
    document.getElementById('cfgProfName').value = db.settings.profName || '';
    document.getElementById('cfgPixKey').value = db.settings.pixKey || '';
    document.getElementById('cfgCity').value = db.settings.city || '';
    document.getElementById('cfgBillingTpl').value = db.settings.billingTemplate || '';
    document.getElementById('cfgGoogleClientId').value = db.settings.googleClientId || '';
  }

  function saveSettings() {
    db.settings.profName = document.getElementById('cfgProfName').value.trim();
    db.settings.pixKey = document.getElementById('cfgPixKey').value.trim();
    db.settings.city = document.getElementById('cfgCity').value.trim();
    db.settings.billingTemplate = document.getElementById('cfgBillingTpl').value;
    db.settings.googleClientId = document.getElementById('cfgGoogleClientId').value.trim();
    saveDB(true);
    alert('Configurações salvas!');
  }

  window.addEventListener('DOMContentLoaded', initDB);