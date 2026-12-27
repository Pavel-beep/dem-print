function bindRoving<T extends HTMLElement>(
  tabs: T[],
  activate: (tab: T, focus: boolean) => void,
  keys: { next: string[]; prev: string[] },
): void {
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab, false));
    tab.addEventListener('keydown', (event) => {
      let target: T | undefined;
      if (keys.next.includes(event.key)) target = tabs[(index + 1) % tabs.length];
      else if (keys.prev.includes(event.key)) target = tabs[(index - 1 + tabs.length) % tabs.length];
      else if (event.key === 'Home') target = tabs[0];
      else if (event.key === 'End') target = tabs[tabs.length - 1];
      if (target) {
        event.preventDefault();
        activate(target, true);
      }
    });
  });
}

/** Вкладки раздела «Нет файла? Не проблема!»: клик, стрелки, Home/End. */
export function initCaseTabs(): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-case-tab]'));
  const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-case-panel]'));
  if (tabs.length === 0) return;
  const track = tabs[0].closest<HTMLElement>('.tabs');
  const setThumb = (tab: HTMLButtonElement) => {
    if (track) track.style.setProperty('--tab-index', String(Math.max(0, tabs.indexOf(tab))));
  };

  const activate = (tab: HTMLButtonElement, focus: boolean) => {
    const id = tab.dataset.caseTab;
    setThumb(tab);
    for (const t of tabs) {
      const on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    }
    for (const panel of panels) {
      const on = panel.dataset.casePanel === id;
      panel.hidden = !on;
      panel.classList.toggle('is-active', on);
    }
    if (focus) tab.focus();
  };

  setThumb(tabs.find((t) => t.getAttribute('aria-selected') === 'true') ?? tabs[0]);
  bindRoving(tabs, activate, { next: ['ArrowRight'], prev: ['ArrowLeft'] });
}
