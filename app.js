const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

// ── State ──
const state = {
  step:    1,
  zone:    null,
  date:    null,
  dateIso: null,
  time:    null,
  guests:  2,
  name:    '',
  phone:   '',
  wishes:  '',
};

const ZONE_CAPACITY = { 'Главный зал': 4, 'VIP 1': 1, 'VIP 2': 1 };

let bookings = [];
const bookingsPromise = fetch('bookings.json', { cache: 'no-store' })
  .then(r => r.ok ? r.json() : [])
  .then(data => { bookings = data; })
  .catch(() => { bookings = []; });

const TOTAL_STEPS = 4;

// ── DOM refs ──
const steps    = document.querySelectorAll('.step');
const dots     = document.querySelectorAll('.progress__dot');
const successEl = document.getElementById('success');
const appEl     = document.getElementById('appBody');

// ── Progress ──
function updateProgress() {
  dots.forEach((d, i) => {
    d.classList.remove('progress__dot--active', 'progress__dot--done');
    if (i + 1 === state.step)   d.classList.add('progress__dot--active');
    if (i + 1 < state.step)     d.classList.add('progress__dot--done');
  });
}

function showStep(n) {
  state.step = n;
  steps.forEach(s => s.classList.remove('step--active'));
  document.getElementById(`step${n}`).classList.add('step--active');
  updateProgress();
}

function next() { if (state.step < TOTAL_STEPS) showStep(state.step + 1); }
function back() { if (state.step > 1)            showStep(state.step - 1); }

// ── Step 1: Zone ──
const zoneBtns = document.querySelectorAll('.zone-card');
const nextZone = document.getElementById('nextZone');

zoneBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    zoneBtns.forEach(b => b.classList.remove('zone-card--selected'));
    btn.classList.add('zone-card--selected');
    state.zone = btn.dataset.zone;
    nextZone.disabled = false;
  });
});

nextZone.addEventListener('click', () => { if (state.zone) next(); });

// ── Step 2: Date ──
function buildDateChips() {
  const container = document.getElementById('dateChips');
  container.innerHTML = '';
  const days = ['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
  const months = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];

  for (let i = 0; i < 14; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const label = i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : days[d.getDay()];
    const dateStr = `${d.getDate()} ${months[d.getMonth()]}`;
    const iso = d.toISOString().split('T')[0];

    const chip = document.createElement('div');
    chip.className = 'chip';
    chip.dataset.date = iso;
    chip.dataset.label = dateStr;
    chip.innerHTML = `<div class="chip__day">${label}</div><div class="chip__date">${dateStr}</div>`;
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('chip--selected'));
      chip.classList.add('chip--selected');
      state.date = chip.dataset.label;
      state.dateIso = chip.dataset.date;
      state.isToday = (i === 0);
      document.getElementById('nextDate').disabled = false;
    });
    container.appendChild(chip);
  }
}

document.getElementById('nextDate').addEventListener('click', async () => {
  if (!state.date) return;
  await bookingsPromise;
  buildTimeGrid(state.isToday);
  next();
});
document.getElementById('backDate').addEventListener('click', back);

// ── Step 3: Time ──
const TIME_EVENING = ['18:00','19:00','20:00','21:00','22:00','23:00','00:00'];
const TIME_NIGHT   = ['01:00','02:00','03:00','04:00','05:00'];

function buildTimeGrid(isToday) {
  let slots = isToday ? TIME_EVENING : [...TIME_EVENING, ...TIME_NIGHT];

  if (isToday) {
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    slots = slots.filter(t => {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m > nowMinutes;
    });
  }

  const grid = document.getElementById('timeGrid');
  grid.innerHTML = '';
  state.time = null;
  document.getElementById('nextTime').disabled = true;

  if (slots.length === 0) {
    grid.innerHTML = '<div class="time-empty">На сегодня свободного времени не осталось</div>';
    return;
  }

  const capacity = ZONE_CAPACITY[state.zone] ?? 1;

  slots.forEach(t => {
    const takenCount = bookings.filter(b =>
      b.zone === state.zone && b.dateIso === state.dateIso && b.time === t
    ).length;
    const isTaken = takenCount >= capacity;

    const btn = document.createElement('div');
    btn.className = 'time-btn' + (isTaken ? ' time-btn--taken' : '');
    btn.textContent = t;

    if (isTaken) {
      btn.title = 'Занято';
    } else {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.time-btn').forEach(b => b.classList.remove('time-btn--selected'));
        btn.classList.add('time-btn--selected');
        state.time = t;
        document.getElementById('nextTime').disabled = false;
      });
    }
    grid.appendChild(btn);
  });
}

document.getElementById('nextTime').addEventListener('click', () => { if (state.time) next(); });
document.getElementById('backTime').addEventListener('click', back);

// ── Step 4: Guests + Info ──
const guestVal = document.getElementById('guestVal');

document.getElementById('guestMinus').addEventListener('click', () => {
  if (state.guests > 1) { state.guests--; guestVal.textContent = state.guests; }
});
document.getElementById('guestPlus').addEventListener('click', () => {
  if (state.guests < 10) { state.guests++; guestVal.textContent = state.guests; }
});

const nameInput   = document.getElementById('inputName');
const phoneInput  = document.getElementById('inputPhone');
const wishesInput = document.getElementById('inputWishes');
const submitBtn   = document.getElementById('submitBtn');

// ── Phone mask: +7 (999) 999-99-99 ──
function formatPhone(raw) {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('7') || digits.startsWith('8')) digits = digits.slice(1);
  digits = digits.slice(0, 10);

  let out = '+7';
  if (digits.length > 0) out += ' (' + digits.slice(0, 3);
  if (digits.length >= 3) out += ')';
  if (digits.length > 3) out += ' ' + digits.slice(3, 6);
  if (digits.length > 6) out += '-' + digits.slice(6, 8);
  if (digits.length > 8) out += '-' + digits.slice(8, 10);
  return out;
}

phoneInput.addEventListener('input', () => {
  const caretAtEnd = phoneInput.selectionEnd === phoneInput.value.length;
  phoneInput.value = formatPhone(phoneInput.value);
  if (caretAtEnd) phoneInput.setSelectionRange(phoneInput.value.length, phoneInput.value.length);
});
phoneInput.addEventListener('focus', () => {
  if (!phoneInput.value) phoneInput.value = '+7 ';
});

function checkForm() {
  const ok = nameInput.value.trim().length > 1 && phoneInput.value.trim().length > 6;
  submitBtn.disabled = !ok;
}

nameInput.addEventListener('input', checkForm);
phoneInput.addEventListener('input', checkForm);

document.getElementById('backInfo').addEventListener('click', back);

submitBtn.addEventListener('click', submit);

function submit() {
  state.name   = nameInput.value.trim();
  state.phone  = phoneInput.value.trim();
  state.wishes = wishesInput.value.trim();

  const payload = {
    zone:    state.zone,
    date:    state.date,
    dateIso: state.dateIso,
    time:    state.time,
    guests:  state.guests,
    name:    state.name,
    phone:   state.phone,
    wishes:  state.wishes,
  };

  if (tg) {
    tg.sendData(JSON.stringify(payload));
  } else {
    // Dev fallback
    console.log('Booking:', payload);
    showSuccess();
  }
}

// Telegram closes the WebApp after sendData — but show success immediately
if (tg) {
  // Some clients don't close immediately, show success anyway
  const orig = tg.sendData.bind(tg);
  tg.sendData = (data) => { orig(data); showSuccess(); };
}

function showSuccess() {
  appEl.style.display = 'none';
  successEl.classList.add('success--active');

  // Fill in summary
  document.getElementById('sDate').textContent  = state.date;
  document.getElementById('sTime').textContent  = state.time;
  document.getElementById('sZone').textContent  = state.zone;
  document.getElementById('sGuests').textContent = state.guests;
  document.getElementById('sPhone').textContent  = state.phone;

  const wishesRow = document.getElementById('sWishesRow');
  if (state.wishes) {
    document.getElementById('sWishes').textContent = state.wishes;
    wishesRow.style.display = '';
  } else {
    wishesRow.style.display = 'none';
  }
}

document.getElementById('closeBtn').addEventListener('click', () => {
  if (tg) tg.close();
});

// ── Init ──
buildDateChips();
showStep(1);
