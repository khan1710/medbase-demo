(function (root) {
  const dictionaries = root.__MEDBASE__?.i18n || {};
  const supported = Object.keys(dictionaries);
  const textKeys = new Map(
    Object.entries(dictionaries.ru || {}).map(([key, value]) => [value, key])
  );
  const translatedNodes = new WeakMap();
  const translatedElements = new WeakMap();
  const translatedAttributes = new WeakMap();
  const locales = { ru: 'ru-RU', en: 'en', uz: 'uz-UZ', kk: 'kk-KZ', ky: 'ky-KG' };
  let current = 'ru';

  try {
    const saved = root.localStorage.getItem('medbase-lang');
    if (supported.includes(saved)) current = saved;
  } catch {
    // Language selection remains available for the current page session.
  }

  function t(key, values) {
    const template = dictionaries[current]?.[key] ?? dictionaries.ru?.[key] ?? key;
    return template.replace(/\{(\w+)\}/g, (match, name) =>
      values && Object.prototype.hasOwnProperty.call(values, name) ? values[name] : match
    );
  }

  function translatePhrase(source) {
    const key = textKeys.get(source.replace(/\s+/g, ' ').trim());
    if (key) return t(key);

    let match = source.match(/^Очистить \((\d+)\)$/);
    if (match) return t('diseases.clearCount', { n: match[1] });

    match = source.match(/^Найдено заболеваний: (\d+)$/);
    if (match) return t('diseases.count', { n: match[1] });

    match = source.match(/^Выбрано симптомов: (\d+)$/);
    if (match) return t('diseases.selectedCount', { n: match[1] });

    match = source.match(/^Нажмите для выбора симптома: (.+)$/);
    if (match) return t('symptoms.clickTitle', { value: match[1] });

    match = source.match(/^Нажмите для фильтрации по системе: (.*)\nЗаболеваний: (\d+)$/);
    if (match) return t('systems.clickTitle', { system: match[1], count: match[2] });

    match = source.match(/^(Общие симптомы|Дыхательная система|Пищеварительная система|Кожа и слизистые|Нервная система|Мочеполовая система|Сердечно-сосудистая система|Опорно-двигательная система) \((\d+)\)$/);
    if (match) {
      const groups = {
        'Общие симптомы': 'symptoms.group.general',
        'Дыхательная система': 'symptoms.group.respiratory',
        'Пищеварительная система': 'symptoms.group.digestive',
        'Кожа и слизистые': 'symptoms.group.skin',
        'Нервная система': 'symptoms.group.nervous',
        'Мочеполовая система': 'symptoms.group.urinary',
        'Сердечно-сосудистая система': 'symptoms.group.cardiovascular',
        'Опорно-двигательная система': 'symptoms.group.musculoskeletal'
      };
      return `${t(groups[match[1]])} (${match[2]})`;
    }

    match = source.match(/^Основные системы \((\d+)\)$/);
    if (match) return t('systems.mainCount', { n: match[1] });

    match = source.match(/^Комбинированные системы \((\d+)\)$/);
    if (match) return t('systems.combinedCount', { n: match[1] });

    match = source.match(/^Норма для (всех|мужчин|женщин|детей):(?: (.+))?$/);
    if (match) {
      const groups = {
        'всех': 'lab.groupAll',
        'мужчин': 'lab.groupMale',
        'женщин': 'lab.groupFemale',
        'детей': 'lab.groupChildren'
      };
      const label = t('lab.referenceFor', { group: t(groups[match[1]]) });
      return match[2] ? `${label} ${match[2]}` : label;
    }

    const themeLabels = {
      'Светлая · авто': 'theme.lightAuto',
      'Тёмная · авто': 'theme.darkAuto',
      'Светлая': 'theme.lightLabel',
      'Тёмная': 'theme.darkLabel',
      'Авто': 'theme.autoLabel'
    };
    if (themeLabels[source]) return t(themeLabels[source]);

    return source;
  }

  function translateTextNode(node) {
    if (node.parentElement?.matches('script, style')) return;
    const source = translatedNodes.has(node) ? translatedNodes.get(node) : node.nodeValue;
    if (!translatedNodes.has(node)) translatedNodes.set(node, source);

    const match = source.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!match) return;
    const translated = `${match[1]}${translatePhrase(match[2])}${match[3]}`;
    if (node.nodeValue !== translated) node.nodeValue = translated;
  }

  function translateAttribute(element, attribute) {
    const keyAttribute = {
      placeholder: 'data-i18n-placeholder',
      title: 'data-i18n-title',
      content: 'data-i18n-content',
      'aria-label': 'data-i18n-aria-label'
    }[attribute];
    const key = keyAttribute && element.getAttribute(keyAttribute);
    const source = translatedAttributes.get(element)?.[attribute] ?? element.getAttribute(attribute);
    if (source == null) return;

    let values = translatedAttributes.get(element);
    if (!values) {
      values = {};
      translatedAttributes.set(element, values);
    }
    if (!(attribute in values)) values[attribute] = source;

    const translated = key ? t(key) : translatePhrase(values[attribute]);
    if (element.getAttribute(attribute) !== translated) {
      element.setAttribute(attribute, translated);
    }
  }

  function applyToDOM(target = document.documentElement) {
    if (!target) return;

    if (target.nodeType === Node.TEXT_NODE) {
      translateTextNode(target);
      return;
    }
    if (![Node.ELEMENT_NODE, Node.DOCUMENT_NODE, Node.DOCUMENT_FRAGMENT_NODE].includes(target.nodeType)) return;

    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement?.matches('script, style')
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) translateTextNode(node);

    const elements = target.nodeType === Node.ELEMENT_NODE
      ? [target, ...target.querySelectorAll('*')]
      : target.querySelectorAll('*');

    elements.forEach(element => {
      const key = element.getAttribute('data-i18n');
      if (key && !element.children.length) {
        const source = translatedElements.has(element)
          ? translatedElements.get(element)
          : element.textContent;
        if (!translatedElements.has(element)) translatedElements.set(element, source);
        const translated = t(key, { value: source });
        if (element.textContent !== translated) element.textContent = translated;
      }

      ['placeholder', 'title', 'content', 'aria-label'].forEach(attribute => {
        if (element.hasAttribute(attribute)) translateAttribute(element, attribute);
      });
    });
  }

  function setLang(lang) {
    if (!Object.prototype.hasOwnProperty.call(dictionaries, lang) || lang === current) return;
    current = lang;
    try {
      root.localStorage.setItem('medbase-lang', lang);
    } catch {
      // Language selection remains available for the current page session.
    }
    document.documentElement.lang = lang;
    applyToDOM();
    document.dispatchEvent(new CustomEvent('languagechange', { detail: { lang } }));
  }

  const i18n = {
    supported,
    get current() { return current; },
    t,
    setLang,
    applyToDOM,
    localize(record, translations, keyField) {
      if (!record || current === 'ru') return record;
      const localized = translations?.[current]?.[record[keyField]];
      return localized ? { ...record, ...localized } : record;
    },
    get locale() {
      return locales[current] || current;
    }
  };

  root.MedBase = root.MedBase || {};
  root.MedBase.i18n = i18n;

  const observer = new MutationObserver(records => {
    records.forEach(record => {
      if (record.type === 'childList') {
        record.addedNodes.forEach(node => applyToDOM(node));
      } else if (record.type === 'characterData') {
        applyToDOM(record.target);
      } else if (record.type === 'attributes') {
        translateAttribute(record.target, record.attributeName);
      }
    });
  });

  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['placeholder', 'title', 'content', 'aria-label']
  });

  function initializeLanguageControls() {
    document.documentElement.lang = current;

    const select = document.getElementById('langSwitcher');
    const mobileButton = document.getElementById('mobile-lang-toggle');
    const mobileLabel = document.getElementById('mobile-lang-label');
    const menu = document.getElementById('langMenu');

    function syncControls() {
      if (select) select.value = current;
      if (mobileLabel) mobileLabel.textContent = current.toUpperCase();
      menu?.querySelectorAll('[data-lang]').forEach(button => {
        const active = button.dataset.lang === current;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    }

    select?.addEventListener('change', event => setLang(event.target.value));
    document.addEventListener('languagechange', syncControls);

    let pressTimer;
    let suppressClick = false;
    mobileButton?.addEventListener('pointerdown', () => {
      clearTimeout(pressTimer);
      suppressClick = false;
      pressTimer = setTimeout(() => {
        suppressClick = true;
        menu?.classList.toggle('hidden');
      }, 500);
    });
    mobileButton?.addEventListener('pointerup', () => clearTimeout(pressTimer));
    mobileButton?.addEventListener('pointercancel', () => {
      clearTimeout(pressTimer);
      suppressClick = false;
    });
    mobileButton?.addEventListener('click', () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      const index = supported.indexOf(current);
      setLang(supported[(index + 1) % supported.length]);
    });

    menu?.querySelectorAll('[data-lang]').forEach(button => {
      button.addEventListener('click', () => {
        setLang(button.dataset.lang);
        menu.classList.add('hidden');
      });
    });

    document.addEventListener('click', event => {
      if (!menu || menu.classList.contains('hidden')) return;
      if (event.target.closest('#langMenu, #mobile-lang-toggle')) return;
      menu.classList.add('hidden');
    });

    syncControls();
    applyToDOM();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeLanguageControls, { once: true });
  } else {
    initializeLanguageControls();
  }
})(window);
