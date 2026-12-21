'use strict';

const header = document.querySelector('.masthead');
const menu = document.querySelector('#navigation');
const toggle = document.querySelector('.menu-toggle');
const mobile = window.matchMedia('(max-width: 740px)');

function setMenu(open) {
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menu.classList.toggle('open', open);
}

header.classList.add('enhanced');
toggle.hidden = false;
toggle.addEventListener('click', () => {
  const open = !menu.classList.contains('open');
  setMenu(open);
  if (open) menu.querySelector('a').focus({ preventScroll: true });
});
document.addEventListener('click', (event) => {
  if (!toggle.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.classList.contains('open')) {
    setMenu(false);
    toggle.focus();
  }
});
header.addEventListener('focusout', (event) => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
});
mobile.addEventListener('change', () => setMenu(false));

// The sliders share input handling but keep independent positions.
function bindSlider(root, viewport, { distance, preview, settle }) {
  let drag = null;

  function stepBy(step) {
    drag = null;
    settle(step, 0, true);
  }

  root.querySelectorAll('.slider-arrow').forEach(button => {
    button.addEventListener('click', () => stepBy(Number(button.dataset.step)));
  });
  root.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    stepBy(event.key === 'ArrowLeft' ? -1 : 1);
  });

  viewport.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.step) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        drag = null;
        return;
      }
      drag.width = distance();
    }
    const step = dx < 0 ? 1 : -1;
    drag.offset = Math.max(-100, Math.min(100, dx / drag.width * 100));
    preview(step, drag.offset, drag.step !== step);
    drag.step = step;
  });

  function finish(event) {
    if (event.pointerId !== drag?.id) return;
    const { step, offset, time } = drag;
    drag = null;
    if (!step) return;
    const flick = event.timeStamp - time < 250 && Math.abs(offset) > 5;
    settle(step, offset, event.type === 'pointerup' && (Math.abs(offset) > 16 || flick));
  }

  viewport.addEventListener('pointerup', finish);
  viewport.addEventListener('pointercancel', finish);
  viewport.addEventListener('lostpointercapture', finish);

  // Ignore the momentum events after a horizontal trackpad gesture.
  let wheelDistance = 0;
  let lastWheel = -Infinity;
  viewport.addEventListener('wheel', event => {
    if (drag || event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    if (event.cancelable) event.preventDefault();
    if (event.timeStamp - lastWheel > 180) wheelDistance = 0;
    lastWheel = event.timeStamp;
    if (Math.abs(wheelDistance) >= 36) return;
    wheelDistance += event.deltaX * (event.deltaMode === 0 ? 1 : 16);
    if (Math.abs(wheelDistance) >= 36) stepBy(Math.sign(wheelDistance));
  }, { passive: false });

  return () => { drag = null; };
}

const tabList = document.querySelector('#chocolates [role="tablist"]');
const tabs = [...tabList.querySelectorAll('[role="tab"]')];
const carousel = document.querySelector('.collection-photo');
const gallery = document.querySelector('#collection-photos');
const allPhotos = [...gallery.querySelectorAll('img')];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let photos = [];
let currentPhoto = 0;

const neighbor = step => (currentPhoto + step + photos.length) % photos.length;
const translate = percent => 'translateX(' + percent + '%)';

function resetPhotos() {
  for (const photo of photos) {
    photo.getAnimations().forEach(animation => animation.cancel());
    photo.style.transform = '';
  }
}

function selectPhoto(index) {
  currentPhoto = index;
  gallery.style.setProperty('--photo-count', photos.length);
  gallery.style.setProperty('--photo-index', index);
  for (const photo of allPhotos) {
    photo.setAttribute('aria-hidden', String(photo !== photos[index]));
  }
}

// Selecting a tab loads its photos. Browsing photos never changes the tab.
function selectCollection(activeTab) {
  cancelPhotoGesture();
  resetPhotos();
  for (const tab of tabs) {
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    const selected = tab === activeTab;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = panel.tabIndex = selected ? 0 : -1;
    panel.setAttribute('aria-hidden', String(!selected));
  }
  const id = activeTab.getAttribute('aria-controls');
  photos = allPhotos.filter(photo => photo.dataset.collection === id);
  selectPhoto(0);
}

tabs.forEach(tab => tab.addEventListener('click', () => {
  if (tab.getAttribute('aria-selected') !== 'true') selectCollection(tab);
}));

// Arrow keys move focus in the tab list. Enter or Space activates a tab.
tabList.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const index = tabs.indexOf(event.target);
  let next;
  switch (event.key) {
    case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
    case 'ArrowRight': next = (index + 1) % tabs.length; break;
    case 'Home': next = 0; break;
    case 'End': next = tabs.length - 1; break;
    default: return;
  }
  event.preventDefault();
  tabs[next].focus({ preventScroll: true });
});

// Both photos start where the pointer left them, even on a short swipe back.
function slideTo(index, step = Math.sign(index - currentPhoto), offset = 0, advance = true) {
  if (index === currentPhoto) return;
  const outgoing = photos[currentPhoto];
  const incoming = photos[index];
  cancelPhotoGesture();
  resetPhotos();
  if (advance) selectPhoto(index);
  if (reducedMotion.matches) return;

  const end = advance ? -step * 100 : 0;
  const timing = { duration: 180 + 2.5 * Math.abs(end - offset), easing: 'cubic-bezier(.22,.7,.22,1)' };
  outgoing.animate({ transform: [translate(offset), translate(end)] }, timing);
  incoming.animate({ transform: [translate(offset + step * 100), translate(end + step * 100)] }, timing);
}

const cancelPhotoGesture = bindSlider(carousel, gallery, {
  distance: () => gallery.clientWidth,
  preview(step, offset, changedDirection) {
    if (changedDirection) resetPhotos();
    photos[currentPhoto].style.transform = translate(offset);
    photos[neighbor(step)].style.transform = translate(offset + step * 100);
  },
  settle(step, offset, advance) {
    slideTo(neighbor(step), step, offset, advance);
  },
});

carousel.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key !== 'Home' && event.key !== 'End') return;
  event.preventDefault();
  slideTo(event.key === 'Home' ? 0 : photos.length - 1);
});
selectCollection(tabs.find(tab => tab.getAttribute('aria-selected') === 'true'));

// Keep one photo outside each edge for seamless wrapping.
const journal = document.querySelector('.journal-slider');
const posts = document.getElementById('instagram-posts');
const postDistance = () => posts.children[1].offsetLeft - posts.children[0].offsetLeft;

function updateVisiblePosts() {
  const count = Number(getComputedStyle(posts).getPropertyValue('--visible'));
  [...posts.children].forEach((item, index) => {
    item.inert = index === 0 || index > count;
  });
}

posts.prepend(posts.lastElementChild);
posts.classList.add('looping');
updateVisiblePosts();
new ResizeObserver(updateVisiblePosts).observe(posts);

bindSlider(journal, journal.querySelector('.journal-window'), {
  distance: postDistance,
  preview(step, offset, changedDirection) {
    if (changedDirection) posts.getAnimations().forEach(animation => animation.cancel());
    posts.style.transform = 'translateX(' + offset * postDistance() / 100 + 'px)';
  },
  settle(step, offset, advance) {
    const shift = advance ? step : 0;
    const start = (shift + offset / 100) * postDistance();
    posts.getAnimations().forEach(animation => animation.cancel());
    posts.style.transform = '';
    if (shift) {
      if (step === 1) posts.append(posts.firstElementChild);
      else posts.prepend(posts.lastElementChild);
      updateVisiblePosts();
    }
    if (!reducedMotion.matches && start) {
      posts.animate({ transform: ['translateX(' + start + 'px)', 'translateX(0)'] },
        { duration: 400, easing: 'cubic-bezier(.22,.7,.22,1)' });
    }
  },
});

// Display the shop's own local time, regardless of the visitor's time zone.
const shopClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

function displayTime(value) {
  const [h, m] = value.split(':');
  return (Number(h) % 12 || 12) + ':' + m + (Number(h) < 12 ? ' AM' : ' PM');
}

function displayHours(hours) {
  return hours ? hours.map(displayTime).join(' – ') : 'Closed';
}

function showWeek() {
  const groups = [];
  for (const [day, hours] of Object.entries(salviHours.weekly)) {
    const label = displayHours(hours);
    const previous = groups[groups.length - 1];
    if (previous && previous.label === label) previous.last = day;
    else groups.push({ first: day, last: day, label });
  }
  const rows = groups.map(({ first, last, label }) => {
    const line = document.createElement('p');
    const days = first === last ? first : first + ' – ' + last;
    line.append(days, document.createElement('br'), label);
    return line;
  });
  document.getElementById('weekly-hours').replaceChildren(...rows);
}

function updateStatus(now = new Date()) {
  const local = Object.fromEntries(shopClock.formatToParts(now).map(part => [part.type, part.value]));
  const date = [local.year, local.month, local.day].join('-');
  const clock = local.hour + ':' + local.minute;
  const special = Object.hasOwn(salviHours.specialHours, date);
  const hours = special ? salviHours.specialHours[date] : salviHours.weekly[local.weekday];
  let message = 'Closed today';
  if (hours) {
    if (clock < hours[0]) message = 'Opens today at ' + displayTime(hours[0]);
    else if (clock < hours[1]) message = 'Open until ' + displayTime(hours[1]);
    else message = 'Closed for the day';
  }
  if (special && hours) message = 'Today · ' + displayHours(hours);
  document.getElementById('today').textContent = message;
  document.getElementById('year').textContent = local.year;
}

showWeek();
updateStatus();
setInterval(updateStatus, 60000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateStatus();
});

// Pin coordinates are percentages of the uncropped, square Salvi photographs.
const chocolateDetails = {
  assorted: {
    image: 'assorted-photo',
    points: [
      { x: 64, y: 47, label: 'Almond', title: ['Whole', 'almonds'],
        copy: 'The cut face of this chocolate reveals whole almonds held together by a thin layer of chocolate.' },
      { x: 46, y: 26, label: 'Wafer', title: ['Layered', 'wafer'],
        copy: 'Thin, crisp wafers alternate with soft cream under a chocolate coating.' },
      { x: 31, y: 76, label: 'Pistachio', title: ['Pistachio', 'topping'],
        copy: 'A scattering of chopped pistachios adds color and crunch to the top of this piece.' },
    ],
  },
  crisp: {
    image: 'assorted-crisp',
    points: [
      { x: 45, y: 60, label: 'Filling', title: ['Golden', 'flakes'],
        copy: 'A bite breaks the chocolate open and releases a cascade of crisp, golden flakes.' },
      { x: 66, y: 34, label: 'Shell', title: ['Smooth', 'shell'],
        copy: 'The upright piece shows the smooth curve of the shell. You can see how thin it is at the broken edge beside it.' },
      { x: 17, y: 77, label: 'Truffle', title: ['Cocoa', 'dusting'],
        copy: 'A fine dusting of cocoa gives the round truffle its soft, matte finish.' },
    ],
  },
  fruit: {
    image: 'fruit-pour',
    points: [
      { x: 38, y: 58, label: 'Shell', title: ['Chocolate', 'shell'],
        copy: 'The smooth shell gives a little snap as you bite into the softer center.' },
      { x: 59, y: 68, label: 'Pistachio', title: ['Whole', 'pistachios'],
        copy: 'Whole pistachios bring a buttery crunch to each bite of fruit and chocolate.' },
      { x: 46, y: 78, label: 'Fruit', title: ['Fruit', 'filling'],
        copy: 'A hint of tartness in the soft fruit balances the sweetness of the chocolate.' },
    ],
  },
  season: {
    image: 'season-photo',
    points: [
      { x: 33, y: 35, label: 'Shell', title: ['Curved', 'shell'],
        copy: 'A crisp chocolate shell follows the curve of a Christmas ornament.' },
      { x: 50, y: 41, label: 'Nuts', title: ['Nut', 'cluster'],
        copy: 'A cluster of nuts sits just inside the shell, above two contrasting layers.' },
      { x: 68, y: 44, label: 'Layers', title: ['Hidden', 'layers'],
        copy: 'A ribbon of red runs across the pale center, just above the golden base.' },
    ],
  },
};

const inside = document.getElementById('inside');
const explore = document.querySelector('.explore-inside');
const insideImage = document.getElementById('inside-image');
const note = document.getElementById('tasting-note');
const pins = [...inside.querySelectorAll('.inside-pin')];
const choices = [...inside.querySelectorAll('.inside-options button')];

function highlightPoint(index) {
  const point = chocolateDetails[inside.dataset.detail].points[index];
  pins.forEach((pin, i) => {
    pin.setAttribute('aria-pressed', String(index === i));
    choices[i].setAttribute('aria-pressed', String(index === i));
  });
  note.querySelector('span').textContent = point.title[0];
  note.querySelector('em').textContent = point.title[1];
  note.querySelector('p').textContent = point.copy;
  if (inside.open && !reducedMotion.matches) {
    note.getAnimations().forEach(animation => animation.cancel());
    note.animate({ opacity: [.4, 1], transform: ['translateY(4px)', 'translateY(0)'] }, 220);
  }
}

pins.forEach((pin, index) => {
  pin.addEventListener('click', () => highlightPoint(index));
  choices[index].addEventListener('click', () => highlightPoint(index));
});

explore.hidden = typeof inside.showModal !== 'function';
explore.addEventListener('click', () => {
  const active = tabs.find(tab => tab.getAttribute('aria-selected') === 'true');
  const id = active.getAttribute('aria-controls');
  // A photo can have its own close-up or share the collection's default.
  const detail = photos[currentPhoto].dataset.detail || id;
  const { image, points } = chocolateDetails[detail];
  const source = document.getElementById(image);
  inside.dataset.collection = id;
  inside.dataset.detail = detail;
  document.getElementById('inside-collection').textContent = active.textContent;
  insideImage.src = source.currentSrc || source.src;
  insideImage.alt = source.alt;
  points.forEach(({ x, y, label, title }, index) => {
    const pin = pins[index];
    pin.style.left = x + '%';
    pin.style.top = y + '%';
    pin.setAttribute('aria-label', title.join(' '));
    choices[index].textContent = label;
  });
  highlightPoint(0);
  inside.showModal();
  inside.scrollTop = 0;
});
inside.querySelector('.inside-close').addEventListener('click', () => inside.close());
inside.addEventListener('click', event => {
  if (event.target === inside) inside.close();
});
inside.addEventListener('close', () => explore.focus({ preventScroll: true }));

// Keep each photograph, its English tasting note and its filters together in the page.
const flavorList = document.getElementById('flavor-list');
const flavors = Array.from(flavorList.children);
const filters = document.querySelector('.flavor-filters');
const moreFlavors = document.getElementById('more-flavors');
const flavorView = document.getElementById('flavor-view');
const flavorImage = document.getElementById('flavor-image');
const initialCount = 8;
let matches = flavors;
let flavorIndex = 0;

function showFlavors(expanded) {
  const visible = expanded ? matches : matches.slice(0, initialCount);
  flavors.forEach(item => { item.hidden = !visible.includes(item); });
  moreFlavors.hidden = matches.length <= initialCount;
  moreFlavors.setAttribute('aria-expanded', String(expanded));
  moreFlavors.textContent = expanded ? 'Show fewer' : 'View all ' + matches.length + ' chocolates';
  document.getElementById('flavor-count').textContent = 'Showing ' + visible.length + ' of ' + matches.length + ' chocolates.';
}

function showFlavor(index) {
  flavorIndex = (index + matches.length) % matches.length;
  const item = matches[flavorIndex];
  const source = item.querySelector('img');
  flavorImage.src = source.src;
  document.getElementById('flavor-name').textContent = item.querySelector('span').textContent;
  document.getElementById('flavor-description').textContent = item.querySelector('p').textContent;
  document.getElementById('flavor-weight').textContent =
    [item.querySelector('.portion')?.textContent, item.querySelector(':scope > small')?.textContent].filter(Boolean).join(' · ');
  if (!flavorView.open) flavorView.showModal();
}

if (typeof flavorView.showModal === 'function') {
  flavorList.classList.add('enhanced');
  filters.hidden = false;
  filters.addEventListener('click', event => {
    const active = event.target.closest('button');
    if (!active) return;
    const filter = active.dataset.filter;
    for (const button of filters.children) button.setAttribute('aria-pressed', String(button === active));
    matches = flavors.filter(item => filter === 'all' || item.dataset.flavors.split(' ').includes(filter));
    showFlavors(false);
  });
  moreFlavors.addEventListener('click', () => {
    const expand = moreFlavors.getAttribute('aria-expanded') !== 'true';
    showFlavors(expand);
    if (expand) matches[initialCount].querySelector('button').focus({ preventScroll: true });
    else {
      filters.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      document.getElementById('flavors').scrollIntoView();
    }
  });
  flavorList.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) showFlavor(matches.indexOf(button.closest('li')));
  });
  flavorView.querySelector('.inside-close').addEventListener('click', () => flavorView.close());
  flavorView.addEventListener('click', event => {
    if (event.target === flavorView) {
      const rect = flavorView.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) flavorView.close();
    }
  });
  bindSlider(flavorView, flavorImage, {
    distance: () => flavorImage.clientWidth,
    preview(step, offset) { flavorImage.style.transform = translate(offset / 3); },
    settle(step, offset, advance) {
      flavorImage.style.transform = '';
      if (advance) showFlavor(flavorIndex + step);
    }
  });
  showFlavors(false);
}

// The large photograph scrolls natively on touchscreens, even without JavaScript.
const giftGallery = document.getElementById('gift-photos');
const giftOptions = document.querySelector('.gift-options');
const giftCaption = document.getElementById('gift-caption');
const gifts = [...giftGallery.children];
const giftButtons = gifts.map((image, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', image.dataset.title);
  button.setAttribute('aria-controls', giftGallery.id);
  const thumbnail = new Image(240, 320);
  thumbnail.loading = 'lazy';
  thumbnail.src = image.dataset.thumb || image.src;
  thumbnail.alt = '';
  button.append(thumbnail);
  button.addEventListener('click', () => scrollGift(index));
  giftOptions.append(button);
  return button;
});

function scrollGift(index) {
  giftGallery.scrollTo({ left: giftGallery.clientWidth * index, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

let currentGift = -1;
function updateGift() {
  const index = Math.max(0, Math.min(gifts.length - 1, Math.round(giftGallery.scrollLeft / giftGallery.clientWidth)));
  if (currentGift === index || !gifts[index]) return;
  currentGift = index;
  giftButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  giftCaption.textContent = gifts[index].dataset.title;
}
giftGallery.addEventListener('scroll', updateGift, { passive: true });
document.getElementById('gifts').addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const index = (currentGift + gifts.length + step) % gifts.length;
  scrollGift(index);
  if (giftOptions.contains(event.target)) giftButtons[index].focus({ preventScroll: true });
});
giftOptions.hidden = false;
updateGift();
