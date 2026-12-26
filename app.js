(function () {
  'use strict';

  const STORAGE_KEY = 'hoc-de-dat-aim-v1';
  const FIXED_TASKS = [
    { key: 'ielts', name: 'Học IELTS' },
    { key: 'cpp', name: 'Học C++' }
  ];
  const DEFAULT_SUBJECTS = [
    'Toán', 'Vật lí', 'Hóa học', 'Sinh học', 'Ngữ văn',
    'Tiếng Anh', 'Lịch sử', 'Địa lí', 'GDCD'
  ];
  const COLUMNS = [
    { key: 'tx1', label: 'TX1', weight: 1 },
    { key: 'tx2', label: 'TX2', weight: 1 },
    { key: 'tx3', label: 'TX3', weight: 1 },
    { key: 'tx4', label: 'TX4', weight: 1 },
    { key: 'gk', label: 'Giữa kì', weight: 2 },
    { key: 'ck', label: 'Cuối kì', weight: 3 }
  ];
  const CORE_KEYS = ['tx1', 'tx2', 'tx3', 'gk', 'ck'];
  const AIM = { subjectCount: 9, minSubjects: 6, threshold: 9.0 };
  const REMINDER = {
    start: 18 * 60,
    end: 23 * 60,
    slots: [18 * 60, 19 * 60, 20 * 60, 21 * 60, 22 * 60, 22 * 60 + 30]
  };

  const $ = (sel) => document.querySelector(sel);
  const pad = (n) => String(n).padStart(2, '0');
  const round2 = (n) => Math.round(n * 100) / 100;
  const fmt = (n) => Number(n).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function nowMinutes() {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }

  function fmtDuration(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h} giờ ${m} phút`;
    if (h > 0) return `${h} giờ`;
    return `${m} phút`;
  }

  function makeDefaultSubjects() {
    return DEFAULT_SUBJECTS.map((name, i) => ({
      id: 'sub-' + (i + 1),
      name,
      scores: { tx1: null, tx2: null, tx3: null, tx4: null, gk: null, ck: null }
    }));
  }

  function loadState() {
    let data = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) data = JSON.parse(raw);
    } catch (err) {
      data = null;
    }
    if (!data || typeof data !== 'object') data = {};
    if (!data.days || typeof data.days !== 'object') data.days = {};
    if (!Array.isArray(data.subjects) || data.subjects.length !== AIM.subjectCount) {
      data.subjects = makeDefaultSubjects();
    } else {
      data.subjects = data.subjects.map((sub, i) => {
        const scores = {};
        COLUMNS.forEach((c) => {
          const v = sub && sub.scores ? sub.scores[c.key] : null;
          scores[c.key] = typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10 ? round2(v) : null;
        });
        return {
          id: sub && sub.id ? sub.id : 'sub-' + (i + 1),
          name: sub && typeof sub.name === 'string' ? sub.name : DEFAULT_SUBJECTS[i],
          scores
        };
      });
    }
    return data;
  }

  let state = loadState();
  let activeDayKey = todayKey();
  let toastTimer = null;

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast('Không thể lưu dữ liệu', 'Trình duyệt có thể đang chặn bộ nhớ cục bộ.');
    }
  }

  function getDay() {
    const key = todayKey();
    if (!state.days[key]) {
      state.days[key] = {
        tasks: [],
        fixed: { ielts: false, cpp: false },
        notifiedSlots: []
      };
    }
    const day = state.days[key];
    if (!Array.isArray(day.tasks)) day.tasks = [];
    if (!day.fixed || typeof day.fixed !== 'object') day.fixed = { ielts: false, cpp: false };
    if (!Array.isArray(day.notifiedSlots)) day.notifiedSlots = [];
    return day;
  }

  function showToast(title, text) {
    const toast = $('#toast');
    toast.innerHTML = '';
    const t = document.createElement('div');
    t.className = 'toast-title';
    t.textContent = title;
    const b = document.createElement('div');
    b.textContent = text;
    toast.append(t, b);
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 6000);
  }

  /* ---------- TABS ---------- */
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      document.querySelectorAll('.tab').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.tab-panel').forEach((panel) => {
        panel.classList.toggle('active', panel.id === 'panel-' + target);
      });
    });
  });

  /* ---------- DAILY TASKS ---------- */
  function renderTasks() {
    const day = getDay();
    const list = $('#taskList');
    list.innerHTML = '';

    day.tasks.forEach((task) => {
      const li = document.createElement('li');
      li.className = 'task-item' + (task.done ? ' done' : '');

      const doneBtn = document.createElement('button');
      doneBtn.className = 'done-btn' + (task.done ? ' is-done' : '');
      doneBtn.textContent = task.done ? 'Đã xong ✓' : 'Đã hoàn thành';
      doneBtn.addEventListener('click', () => {
        task.done = !task.done;
        save();
        renderTasks();
        updateHeaderStats();
      });

      const text = document.createElement('span');
      text.className = 'task-text';
      text.textContent = task.text;

      const time = document.createElement('span');
      time.className = 'task-time';
      time.textContent = task.createdAt || '';

      const del = document.createElement('button');
      del.className = 'icon-btn';
      del.textContent = '×';
      del.title = 'Xóa nhiệm vụ';
      del.setAttribute('aria-label', 'Xóa nhiệm vụ');
      del.addEventListener('click', () => {
        day.tasks = day.tasks.filter((t) => t.id !== task.id);
        save();
        renderTasks();
        updateHeaderStats();
      });

      li.append(doneBtn, text, time, del);
      list.appendChild(li);
    });

    const doneCount = day.tasks.filter((t) => t.done).length;
    $('#taskCount').textContent = day.tasks.length
      ? `Hoàn thành ${doneCount}/${day.tasks.length} nhiệm vụ tự tạo`
      : 'Chưa có nhiệm vụ tự tạo';
  }

  function addTask() {
    const input = $('#taskInput');
    const text = input.value.trim();
    if (!text) return;
    const now = new Date();
    const day = getDay();
    day.tasks.push({
      id: 't-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      text,
      done: false,
      createdAt: `${pad(now.getHours())}:${pad(now.getMinutes())}`
    });
    input.value = '';
    save();
    renderTasks();
    updateHeaderStats();
    input.focus();
  }

  $('#addTaskBtn').addEventListener('click', addTask);
  $('#taskInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addTask();
  });
  $('#clearDoneBtn').addEventListener('click', () => {
    const day = getDay();
    const before = day.tasks.length;
    day.tasks = day.tasks.filter((t) => !t.done);
    if (day.tasks.length === before) return;
    save();
    renderTasks();
  });

  /* ---------- FIXED DAILY REMINDERS ---------- */
  function fixedAllDone() {
    const fixed = getDay().fixed;
    return FIXED_TASKS.every((f) => !!fixed[f.key]);
  }

  function renderFixed() {
    const fixed = getDay().fixed;
    FIXED_TASKS.forEach((f) => {
      const item = $('#fixed-' + f.key);
      const btn = item.querySelector('.done-btn');
      const done = !!fixed[f.key];
      item.classList.toggle('done', done);
      btn.classList.toggle('is-done', done);
      btn.textContent = done ? 'Đã xong ✓' : 'Đã hoàn thành';
    });
  }

  document.querySelectorAll('.done-btn[data-fixed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.fixed;
      const day = getDay();
      day.fixed[key] = !day.fixed[key];
      save();
      renderFixed();
      updateReminderBanner();
      if (fixedAllDone()) {
        showToast('Hoàn thành 2 việc cố định', 'Học IELTS và Học C++ đã xong hôm nay. Tuyệt vời!');
      }
    });
  });

  function updateReminderBanner() {
    const banner = $('#reminderBanner');
    const titleEl = $('#reminderBannerTitle');
    const textEl = $('#reminderBannerText');
    const min = nowMinutes();

    let cls = '';
    let title = '';
    let text = '';

    if (fixedAllDone()) {
      cls = 'done-all';
      title = 'Đã xong 2 việc cố định hôm nay';
      text = 'Học IELTS và Học C++ đều đã hoàn thành. Cứ giữ nhịp mỗi ngày nhé!';
    } else if (min >= REMINDER.end) {
      cls = 'due';
      title = 'Đã quá 23:00 hôm nay';
      text = 'Bạn chưa hoàn thành Học IELTS và Học C++. Hãy bù lại sớm vào ngày mai!';
    } else if (min >= REMINDER.start) {
      cls = 'due';
      title = `Nhắc nhở buổi tối • còn ${fmtDuration(REMINDER.end - min)} đến 23:00`;
      text = 'Đừng quên: Học IELTS và Học C++ trước 11h tối nay!';
    } else {
      title = 'Nhắc nhở buổi tối (trước 23:00)';
      text = `Sẽ nhắc trong khung 18:00–23:00 nếu chưa xong (giữ trang mở hoặc bật thông báo). Còn ${fmtDuration(REMINDER.start - min)} đến khung nhắc nhở.`;
    }

    banner.className = 'reminder-banner' + (cls ? ' ' + cls : '');
    titleEl.textContent = title;
    textEl.textContent = text;
  }


  function fireReminder(force) {
    if (!force && fixedAllDone()) return;
    const title = 'Nhắc nhở: Học IELTS & Học C++';
    const body = 'Còn trước 23:00 tối nay, hãy hoàn thành 2 nhiệm vụ cố định nhé!';
    showToast(title, body);
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, tag: 'hoc-de-dat-aim' });
      } catch (err) { /* ignore */ }
    }
  }

  function checkReminder() {
    const min = nowMinutes();
    const day = getDay();
    updateReminderBanner();
    if (min < REMINDER.start || min >= REMINDER.end || fixedAllDone()) return;

    const lastSlot = REMINDER.slots.slice().reverse().find((s) => s <= min);
    if (lastSlot === undefined || day.notifiedSlots.includes(lastSlot)) return;

    if (day.notifiedSlots.length === 0 || (min - lastSlot) <= 3) {
      day.notifiedSlots.push(lastSlot);
      save();
      fireReminder(false);
    }
  }

  function updateNotifyStatus() {
    const pill = $('#notifyStatus');
    const btn = $('#notifyBtn');
    if (!('Notification' in window)) {
      pill.textContent = 'Không hỗ trợ';
      pill.className = 'status-pill warn';
      btn.textContent = 'Nhắc trên trang';
      return;
    }
    const p = Notification.permission;
    if (p === 'granted') {
      pill.textContent = 'Đã bật thông báo';
      pill.className = 'status-pill on';
      btn.textContent = 'Đã bật ✓';
    } else if (p === 'denied') {
      pill.textContent = 'Bị chặn';
      pill.className = 'status-pill warn';
      btn.textContent = 'Bị chặn';
    } else {
      pill.textContent = 'Chưa bật';
      pill.className = 'status-pill';
      btn.textContent = 'Bật nhắc nhở';
    }
  }

  $('#notifyBtn').addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast('Trình duyệt không hỗ trợ', 'Hãy giữ trang mở vào buổi tối để xem nhắc nhở trên trang.');
      return;
    }
    if (Notification.permission === 'granted') {
      showToast('Đã bật thông báo', 'Bạn sẽ nhận thông báo nhắc học trước 23:00 mỗi tối.');
      return;
    }
    if (Notification.permission === 'denied') {
      showToast('Thông báo bị chặn', 'Hãy cấp quyền thông báo cho trang này trong cài đặt trình duyệt.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      updateNotifyStatus();
      if (perm === 'granted') {
        showToast('Đã bật thông báo', 'Sẽ nhắc bạn học IELTS và C++ mỗi tối trước 23:00.');
      }
    } catch (err) {
      showToast('Không thể bật thông báo', 'Trình duyệt có thể yêu cầu mở qua HTTPS hoặc localhost.');
    }
  });

  $('#testReminderBtn').addEventListener('click', () => fireReminder(true));

  /* ---------- GRADES ---------- */
  function calcSubject(sub) {
    let weighted = 0;
    let weight = 0;
    let entered = 0;
    COLUMNS.forEach((c) => {
      const v = sub.scores[c.key];
      if (v !== null && v !== undefined) {
        weighted += v * c.weight;
        weight += c.weight;
        entered += 1;
      }
    });
    const coreComplete = CORE_KEYS.every((k) => sub.scores[k] !== null && sub.scores[k] !== undefined);
    const hasTx4 = sub.scores.tx4 !== null && sub.scores.tx4 !== undefined;
    const totalWeight = hasTx4 ? 9 : 8;
    return {
      weighted,
      weight,
      entered,
      complete: coreComplete,
      totalWeight,
      officialAvg: coreComplete ? weighted / totalWeight : null,
      provisionalAvg: weight > 0 ? weighted / weight : null
    };
  }

  function needForSubject(sub, calc) {
    if (calc.complete) {
      if (calc.officialAvg >= AIM.threshold - 1e-9) {
        return { tone: 'good', text: 'Đã đạt >= 9.0' };
      }
      const shortfall = AIM.threshold * calc.totalWeight - calc.weighted;
      return {
        tone: 'bad',
        text: `Thiếu ${fmt(shortfall)} điểm (cần tăng +${fmt(shortfall / calc.totalWeight)} điểm TB)`
      };
    }
    if (calc.entered === 0) {
      return { tone: 'neutral', text: 'Chưa nhập điểm' };
    }

    const targetTotal = calc.totalWeight;
    const remainingWeight = targetTotal - calc.weight;
    if (remainingWeight <= 0) {
      return { tone: 'bad', text: 'Chưa đủ cột TX1–TX3, GK, CK' };
    }
    const neededWeighted = AIM.threshold * targetTotal - calc.weighted;
    const required = neededWeighted / remainingWeight;
    const missing = COLUMNS.filter((c) => sub.scores[c.key] === null || sub.scores[c.key] === undefined);

    if (required > 10 + 1e-9) {
      return { tone: 'bad', text: 'Không thể đạt 9.0 nữa' };
    }
    if (required <= 0) {
      return { tone: 'good', text: 'Các cột còn lại chỉ cần >= 0' };
    }
    const prefix = missing.length === 1
      ? `Cần ${missing[0].label} >= ${fmt(required)}`
      : `Cần TB các cột còn lại >= ${fmt(required)}`;
    return {
      tone: required > 9 ? 'bad' : 'neutral',
      text: `${prefix} (thiếu ${fmt(neededWeighted)} điểm)`
    };
  }

  function avgClass(avg) {
    if (avg === null) return 'empty';
    if (avg >= 9 - 1e-9) return 'excellent';
    if (avg >= 8) return 'good';
    if (avg >= 6.5) return 'ok';
    return 'low';
  }

  function renderGradesTable() {
    const tbody = $('#gradesBody');
    tbody.innerHTML = '';
    state.subjects.forEach((sub) => {
      const tr = document.createElement('tr');
      tr.dataset.id = sub.id;

      const nameTd = document.createElement('td');
      nameTd.className = 'cell-subject';
      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.value = sub.name;
      nameInput.maxLength = 30;
      nameInput.setAttribute('aria-label', 'Tên môn học');
      nameInput.addEventListener('input', () => {
        sub.name = nameInput.value.trim() || 'Môn học';
        save();
        updateGradesComputed();
      });
      nameTd.appendChild(nameInput);
      tr.appendChild(nameTd);

      COLUMNS.forEach((col) => {
        const td = document.createElement('td');
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = '0';
        inp.max = '10';
        inp.step = '0.25';
        inp.className = 'score-input';
        inp.placeholder = '—';
        inp.dataset.col = col.key;
        inp.setAttribute('aria-label', `${sub.name} ${col.label}`);
        if (sub.scores[col.key] !== null) inp.value = String(sub.scores[col.key]);

        inp.addEventListener('input', () => {
          const raw = inp.value.trim();
          if (raw === '') {
            sub.scores[col.key] = null;
            inp.classList.remove('invalid');
          } else {
            const val = Number(raw);
            if (!Number.isFinite(val) || val < 0 || val > 10) {
              inp.classList.add('invalid');
              return;
            }
            inp.classList.remove('invalid');
            sub.scores[col.key] = round2(val);
          }
          save();
          updateGradesComputed();
        });
        td.appendChild(inp);
        tr.appendChild(td);
      });

      const avgTd = document.createElement('td');
      avgTd.className = 'avg-cell';
      const avgSpan = document.createElement('span');
      avgSpan.className = 'avg-value';
      avgTd.appendChild(avgSpan);
      tr.appendChild(avgTd);

      const actionTd = document.createElement('td');
      const clearBtn = document.createElement('button');
      clearBtn.className = 'icon-btn';
      clearBtn.textContent = '↺';
      clearBtn.title = 'Xóa điểm môn này';
      clearBtn.setAttribute('aria-label', 'Xóa điểm môn này');
      clearBtn.addEventListener('click', () => {
        COLUMNS.forEach((c) => { sub.scores[c.key] = null; });
        save();
        renderGradesTable();
      });
      actionTd.appendChild(clearBtn);
      tr.appendChild(actionTd);

      tbody.appendChild(tr);
    });
    updateGradesComputed();
  }

  function updateGradesComputed() {
    const results = state.subjects.map((sub) => ({ sub, calc: calcSubject(sub) }));

    results.forEach(({ sub, calc }) => {
      const tr = $('#gradesBody tr[data-id="' + sub.id + '"]');
      if (!tr) return;
      const avgSpan = tr.querySelector('.avg-value');
      const avg = calc.complete ? calc.officialAvg : calc.provisionalAvg;
      avgSpan.className = 'avg-value ' + avgClass(avg);
      avgSpan.textContent = avg === null ? '—' : fmt(avg) + (calc.complete ? '' : '*');
      avgSpan.title = calc.complete
        ? (calc.totalWeight === 9 ? 'Đủ 4 cột TX, chia 9' : 'Không có TX4, chia 8')
        : 'Điểm tạm tính theo các cột đã nhập';
    });

    const countExcellent = results.filter((r) => r.calc.complete && r.calc.officialAvg >= AIM.threshold - 1e-9).length;
    const allComplete = results.every((r) => r.calc.complete);
    const sumAll = results.reduce((acc, r) => acc + (r.calc.officialAvg || 0), 0);
    const overallAvg = sumAll / AIM.subjectCount;
    const needSubjects = Math.max(0, AIM.minSubjects - countExcellent);
    const needPoints = Math.max(0, AIM.threshold * AIM.subjectCount - sumAll);
    const condCountOk = countExcellent >= AIM.minSubjects;
    const condAvgOk = overallAvg >= AIM.threshold - 1e-9;
    const achieved = condCountOk && condAvgOk && allComplete;

    $('#statAvg').textContent = allComplete ? fmt(overallAvg) : (sumAll > 0 ? fmt(overallAvg) + '*' : '--');
    $('#statExcellent').textContent = `${countExcellent}/${AIM.minSubjects}`;
    $('#trophy').classList.toggle('earned', achieved);

    const condCount = $('#cond-count');
    condCount.classList.toggle('met', condCountOk);
    $('#cond-count-detail').textContent = `Hiện có ${countExcellent}/${AIM.minSubjects} môn đạt (>= 9.0)`;
    $('#cond-count-status').textContent = condCountOk ? 'Đạt' : 'Chưa đạt';

    const condAvg = $('#cond-avg');
    condAvg.classList.toggle('met', condAvgOk && allComplete);
    $('#cond-avg-detail').textContent = allComplete
      ? `TB chung: ${fmt(overallAvg)}/9.0 (tổng ${fmt(sumAll)}/81)`
      : `TB chung tạm tính: ${fmt(overallAvg)}/9.0 (môn chưa đủ điểm tính 0)`;
    $('#cond-avg-status').textContent = condAvgOk && allComplete ? 'Đạt' : 'Chưa đạt';

    const verdict = $('#verdict');
    verdict.className = 'verdict ' + (achieved ? 'success' : 'warn');
    if (achieved) {
      $('#verdictText').textContent = 'Chúc mừng! Bạn đã đạt Học sinh xuất sắc: 6 môn có TB >= 9.0 và TB chung 9.0.';
    } else {
      const parts = [];
      if (needSubjects > 0) parts.push(`cần thêm ${needSubjects} môn đạt >= 9.0`);
      if (needPoints > 0) parts.push(`cần tăng tổng điểm thêm ${fmt(needPoints)} để TB chung đạt 9.0`);
      if (!allComplete) parts.push('hãy nhập đủ TX1–TX3, GK, CK cho cả 9 môn');
      $('#verdictText').textContent = parts.length
        ? 'Chưa đạt aim: ' + parts.join('; ') + '.'
        : 'Chưa đạt aim: kiểm tra lại các điều kiện trên.';
    }

    const analysis = $('#analysis');
    analysis.innerHTML = '';

    const overallItem = document.createElement('div');
    overallItem.className = 'analysis-item ' + (achieved ? 'good' : 'neutral');
    const strong = document.createElement('strong');
    strong.textContent = 'Tổng thể: ';
    overallItem.append(strong, document.createTextNode(
      needSubjects > 0
        ? `cần thêm ${needSubjects} môn đạt >= 9.0 (đang có ${countExcellent}/6). `
        : 'Đã đủ 6 môn >= 9.0. '
    ));
    overallItem.append(document.createTextNode(
      needPoints > 0
        ? `Tổng TB hiện tại ${fmt(sumAll)}/81, cần thêm ${fmt(needPoints)} điểm nữa để TB chung đạt 9.0.`
        : 'Tổng TB đã đạt mức 9.0.'
    ));
    analysis.appendChild(overallItem);

    results.forEach(({ sub, calc }) => {
      const need = needForSubject(sub, calc);
      const item = document.createElement('div');
      item.className = 'analysis-item ' + need.tone;
      const s = document.createElement('strong');
      s.textContent = `${sub.name}: `;
      item.append(s, document.createTextNode(need.text));
      analysis.appendChild(item);
    });
  }

  $('#resetGradesBtn').addEventListener('click', () => {
    if (!window.confirm('Đặt lại toàn bộ điểm và tên môn về mặc định?')) return;
    state.subjects = makeDefaultSubjects();
    save();
    renderGradesTable();
    showToast('Đã đặt lại', 'Bảng điểm trở về 9 môn mặc định, chưa có điểm.');
  });

  /* ---------- HEADER STATS & DATE ---------- */
  function updateHeaderStats() {
    const day = getDay();
    const fixedCount = FIXED_TASKS.filter((f) => day.fixed[f.key]).length;
    const allTasks = day.tasks.length + FIXED_TASKS.length;
    const doneTasks = day.tasks.filter((t) => t.done).length + fixedCount;
    $('#statTasks').textContent = `${doneTasks}/${allTasks}`;

    const d = new Date();
    const weekdays = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
    $('#todayPill').textContent = `${weekdays[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  /* ---------- INIT & LOOP ---------- */
  function refreshDayIfChanged() {
    const key = todayKey();
    if (key === activeDayKey) return;
    activeDayKey = key;
    renderTasks();
    renderFixed();
    updateHeaderStats();
    checkReminder();
  }

  renderTasks();
  renderFixed();
  renderGradesTable();
  updateHeaderStats();
  updateNotifyStatus();
  checkReminder();

  setInterval(() => {
    refreshDayIfChanged();
    checkReminder();
  }, 20000);
})();
