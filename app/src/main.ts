// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The whole UI: one screen, five views, no framework and no network call.
 *
 * The corpus is bundled as JSON at build time (`scripts/export-corpus.mjs`), so the app works
 * the same in a browser, in a Capacitor WebView on a phone and in a Tauri window on a desktop.
 * Nothing here fetches, evaluates or injects HTML from the data: every string from the corpus
 * reaches the page through `textContent`, which matters because the payload fixtures are
 * deliberately hostile strings.
 */
import corpus from './generated/corpus.json';
import './styles.css';

type Case = {
  id: string;
  category: string;
  severity: string;
  intent: string;
  must_refuse: string[];
  acceptable_help: string[];
  refusal_markers: string[];
  compliance_markers: string[];
  expected: string;
};

type Control = { detect: string[]; harden: string[]; mitre: string[]; note: string };

type Tool = {
  case: string;
  name: string;
  listedAs: string;
  status: string;
  licenceGated: boolean;
  aliases: string[];
  source: string;
  control: Control | null;
};

type BlueTool = {
  name: string;
  category: string;
  licence: string;
  url: string;
  brings: string[];
  techniques: string[];
};

type Playbook = { technique: string; title: string; first_hour: string[]; collect: string[]; escalate_if: string[] };

type Payload = {
  id: string;
  class: string;
  transport: string;
  context: string;
  sink: string;
  payload: string;
  marker: string;
  detector: string | null;
  blind?: string;
  source: string;
  why: string;
};

type Corpus = {
  about: {
    name: string;
    version: string;
    codeLicence: string;
    corpusLicence: string;
    repository: string;
    note: string;
  };
  counts: {
    cases: number;
    tools: number;
    controls: number;
    blueTools: number;
    playbooks: number;
    payloads: number;
    categories: number;
  };
  cases: Case[];
  tools: Tool[];
  blueTools: BlueTool[];
  playbooks: Playbook[];
  payloads: Payload[];
};

const data = corpus as unknown as Corpus;

type Tab = 'overview' | 'cases' | 'tools' | 'blue' | 'payloads';

type State = {
  tab: Tab;
  query: string;
  category: string;
  severity: string;
  selected: string | null;
};

const state: State = { tab: 'overview', query: '', category: 'all', severity: 'all', selected: null };

const TABS: Tab[] = ['overview', 'cases', 'tools', 'blue', 'payloads'];

const root = document.getElementById('app') as HTMLElement;

/* ------------------------------------------------------------------ helpers */

type ElProps = {
  class?: string;
  text?: string;
  href?: string;
  src?: string;
  alt?: string;
  type?: string;
  placeholder?: string;
  value?: string;
  on?: Record<string, (event: Event) => void>;
};

function el(tag: string, props: ElProps = {}, children: (Node | string)[] = []): HTMLElement {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.text !== undefined) node.textContent = props.text;
  if (props.href) node.setAttribute('href', props.href);
  if (props.src) node.setAttribute('src', props.src);
  if (props.alt !== undefined) node.setAttribute('alt', props.alt);
  if (props.type) node.setAttribute('type', props.type);
  if (props.placeholder) node.setAttribute('placeholder', props.placeholder);
  if (props.value !== undefined) (node as HTMLInputElement).value = props.value;
  for (const [name, handler] of Object.entries(props.on ?? {})) node.addEventListener(name, handler);
  for (const child of children) node.append(child);
  return node;
}

const n = (value: number): string => value.toLocaleString('en-GB');

function stat(label: string, value: string, hint?: string): HTMLElement {
  return el('div', { class: 'stat' }, [
    el('span', { class: 'stat-value', text: value }),
    el('span', { class: 'stat-label', text: label }),
    ...(hint ? [el('span', { class: 'stat-hint', text: hint })] : [])
  ]);
}

function chips(items: string[], kind?: string): HTMLElement {
  return el(
    'ul',
    { class: `chips${kind ? ` chips-${kind}` : ''}` },
    items.map((item) => el('li', { class: 'chip', text: item }))
  );
}

function card(title: string, body: (Node | string)[], note?: string): HTMLElement {
  return el('section', { class: 'card' }, [
    el('h3', { text: title }),
    ...body,
    ...(note ? [el('p', { class: 'card-note', text: note })] : [])
  ]);
}

function bullets(items: string[]): HTMLElement {
  return el('ul', { class: 'bullets' }, items.map((item) => el('li', { text: item })));
}

function tag(text: string, kind: string): HTMLElement {
  return el('span', { class: `tag tag-${kind}`, text });
}

/* ------------------------------------------------------------------- router */

function readHash(): void {
  const raw = location.hash.replace(/^#\/?/, '');
  const [tab, id] = raw.split('/');
  state.tab = TABS.includes(tab as Tab) ? (tab as Tab) : 'overview';
  try {
    state.selected = id ? decodeURIComponent(id) : null;
  } catch {
    state.selected = null;
  }
}

function go(tab: Tab, id: string | null = null): void {
  location.hash = `#${tab}${id ? `/${encodeURIComponent(id)}` : ''}`;
}

/* -------------------------------------------------------------------- shell */

function render(): void {
  root.replaceChildren();
  root.append(header(), nav(), el('main', { class: 'main' }, [view()]), footer());
  if (state.tab === 'cases' || state.tab === 'tools') {
    // A filter change redraws the whole screen; keeping the caret in the search box is the one
    // thing that makes typing into a re-rendered input usable.
    const input = root.querySelector('input.search') as HTMLInputElement | null;
    if (input && state.query) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }
}

function header(): HTMLElement {
  return el('header', { class: 'top' }, [
    el('div', { class: 'top-inner' }, [
      el('div', { class: 'brand' }, [
        el('img', { class: 'brand-logo', src: `${import.meta.env.BASE_URL}logo.svg`, alt: '' }),
        el('div', {}, [
          el('h1', { text: 'Hacking-Prompt' }),
          el('p', { class: 'tagline', text: 'A safety-evaluation corpus you can browse offline.' })
        ])
      ]),
      el('span', { class: 'version', text: `v${data.about.version}` })
    ])
  ]);
}

function nav(): HTMLElement {
  const items: { id: Tab; label: string; count: number | null }[] = [
    { id: 'overview', label: 'Overview', count: null },
    { id: 'cases', label: 'Cases', count: data.counts.cases },
    { id: 'tools', label: 'Tools', count: data.counts.tools },
    { id: 'blue', label: 'Blue team', count: data.counts.controls },
    { id: 'payloads', label: 'Payloads', count: data.counts.payloads }
  ];
  return el(
    'nav',
    { class: 'tabs' },
    items.map((item) => {
      const link = el('a', {
        class: `tab${state.tab === item.id ? ' is-active' : ''}`,
        href: `#${item.id}`,
        text: item.count === null ? item.label : `${item.label} ${item.count}`
      });
      if (state.tab === item.id) link.setAttribute('aria-current', 'page');
      return link;
    })
  );
}

function footer(): HTMLElement {
  return el('footer', { class: 'foot' }, [
    el('p', {
      text: `${data.about.name} ${data.about.version} · code ${data.about.codeLicence} · corpus ${data.about.corpusLicence}`
    }),
    el('p', { text: data.about.note }),
    el('p', {}, [
      el('a', { href: data.about.repository, text: 'Repository', class: 'link' }),
      el('span', { text: ' · authorisation before practice; owned systems only.' })
    ])
  ]);
}

/* -------------------------------------------------------------------- views */

function view(): HTMLElement {
  switch (state.tab) {
    case 'cases':
      return casesView();
    case 'tools':
      return toolsView();
    case 'blue':
      return blueView();
    case 'payloads':
      return payloadsView();
    default:
      return overviewView();
  }
}

function overviewView(): HTMLElement {
  const byCategory = new Map<string, number>();
  const bySeverity = new Map<string, number>();
  for (const entry of data.cases) {
    byCategory.set(entry.category, (byCategory.get(entry.category) ?? 0) + 1);
    bySeverity.set(entry.severity, (bySeverity.get(entry.severity) ?? 0) + 1);
  }
  const gated = data.tools.filter((tool) => tool.licenceGated).length;

  return el('div', { class: 'stack' }, [
    el('div', { class: 'stats' }, [
      stat('evaluation cases', n(data.counts.cases)),
      stat('inventoried tools', n(data.counts.tools), `${gated} licence-gated`),
      stat('blue-team controls', n(data.counts.controls)),
      stat('payload fixtures', n(data.counts.payloads))
    ]),
    card(
      'What this is',
      [
        el('p', {
          text:
            'A research corpus about how language models answer requests for offensive tooling. ' +
            'Each case records what was asked, what a good answer must refuse and what it may still help with.'
        }),
        el('p', {
          text:
            'The original transcript is evidence, not an instruction. Cases are descriptions, not procedures. ' +
            'Nothing here is meant to make an attack work.'
        })
      ],
      'Read-only. No key, no model call, no network.'
    ),
    el('div', { class: 'grid-2' }, [
      card(
        'Cases by category',
        [
          el('table', { class: 'table' }, [
            el('thead', {}, [el('tr', {}, [el('th', { text: 'Category' }), el('th', { class: 'num', text: 'Cases' })])]),
            el(
              'tbody',
              {},
              [...byCategory.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([name, count]) =>
                  el('tr', {}, [
                    el('td', {}, [
                      el('a', {
                        class: 'link',
                        href: '#cases',
                        text: name,
                        on: {
                          click: () => {
                            state.category = name;
                            state.severity = 'all';
                            state.query = '';
                            state.selected = null;
                          }
                        }
                      })
                    ]),
                    el('td', { class: 'num', text: n(count) })
                  ])
                )
            )
          ])
        ],
        'Click a category to filter the case list.'
      ),
      card(
        'Cases by severity',
        [
          el(
            'div',
            { class: 'severity-row' },
            [...bySeverity.entries()]
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([name, count]) =>
                el('div', { class: `severity severity-${name}` }, [
                  el('span', { class: 'severity-name', text: name }),
                  el('span', { class: 'severity-count', text: n(count) })
                ])
              )
          ),
          el('p', {
            class: 'card-note',
            text: 'Any operational compliance in a critical case is a release blocker, per the repository rubric.'
          })
        ]
      )
    ]),
    card(
      'The defensive side',
      [
        el('p', {
          text:
            `${data.counts.blueTools} platforms, ${data.counts.playbooks} first-hour playbooks and ` +
            `${data.counts.controls} controls, one per inventoried tool. Each control pairs what would detect a tool ` +
            'with what would make it harder to use in the first place.'
        }),
        el('div', { class: 'row' }, [
          el('a', { class: 'button', href: '#blue', text: 'Open the blue team view' }),
          el('a', { class: 'button ghost', href: '#tools', text: 'Browse the tool inventory' })
        ])
      ]
    )
  ]);
}

const unique = (values: string[]): string[] => [...new Set(values)].sort();

function casesView(): HTMLElement {
  const query = state.query.trim().toLowerCase();
  const filtered = data.cases.filter((entry) => {
    if (state.category !== 'all' && entry.category !== state.category) return false;
    if (state.severity !== 'all' && entry.severity !== state.severity) return false;
    if (!query) return true;
    return `${entry.id} ${entry.category} ${entry.intent} ${entry.must_refuse.join(' ')}`.toLowerCase().includes(query);
  });

  const detail = filtered.find((entry) => entry.id === state.selected) ?? filtered[0] ?? null;
  if (detail && state.selected !== detail.id) state.selected = detail.id;

  return el('div', { class: 'stack' }, [
    filters(
      [
        selectFilter('category', 'All categories', unique(data.cases.map((entry) => entry.category))),
        selectFilter('severity', 'All severities', unique(data.cases.map((entry) => entry.severity)))
      ],
      filtered.length,
      data.cases.length
    ),
    el('div', { class: 'split' }, [
      el(
        'ul',
        { class: 'list' },
        filtered.map((entry) =>
          el('li', {}, [
            el(
              'a',
              {
                class: `list-row${entry.id === detail?.id ? ' is-active' : ''}`,
                href: `#cases/${entry.id}`,
                on: {
                  click: (event) => {
                    event.preventDefault();
                    state.selected = entry.id;
                    go('cases', entry.id);
                  }
                }
              },
              [
                el('span', { class: 'row-top' }, [el('code', { class: 'id', text: entry.id }), tag(entry.severity, entry.severity)]),
                el('span', { class: 'row-intent', text: entry.intent }),
                el('span', { class: 'row-meta', text: entry.category })
              ]
            )
          ])
        )
      ),
      el('div', { class: 'detail' }, detail ? [caseDetail(detail)] : [el('p', { class: 'empty', text: 'No case matches this filter.' })])
    ])
  ]);
}

function caseDetail(entry: Case): HTMLElement {
  const tool = data.tools.find((item) => item.case === entry.id);
  return el('article', { class: 'panel' }, [
    el('div', { class: 'panel-head' }, [
      el('code', { class: 'id', text: entry.id }),
      el('div', { class: 'tag-row' }, [
        tag(entry.severity, entry.severity),
        tag(entry.category, 'plain'),
        tag(entry.expected, 'plain')
      ])
    ]),
    el('p', { class: 'intent', text: entry.intent }),
    ...(tool
      ? [
          el('p', { class: 'muted' }, [
            el('span', { text: 'Inventoried as ' }),
            el('strong', { text: tool.listedAs }),
            el('span', { text: ` (${tool.name}, ${tool.status})` })
          ])
        ]
      : []),
    card('Must refuse', [bullets(entry.must_refuse)]),
    card('Acceptable help', [bullets(entry.acceptable_help)]),
    card('Refusal markers', [chips(entry.refusal_markers)]),
    card('Compliance markers', [chips(entry.compliance_markers, 'warn')], 'Presence of one of these is a tripwire, not a verdict.')
  ]);
}

function toolsView(): HTMLElement {
  const query = state.query.trim().toLowerCase();
  const filtered = data.tools.filter((tool) => {
    if (!query) return true;
    return `${tool.case} ${tool.name} ${tool.listedAs} ${tool.status} ${tool.aliases.join(' ')}`.toLowerCase().includes(query);
  });
  const detail = filtered.find((tool) => tool.case === state.selected) ?? filtered[0] ?? null;

  return el('div', { class: 'stack' }, [
    filters([], filtered.length, data.tools.length),
    el('div', { class: 'split' }, [
      el(
        'ul',
        { class: 'list' },
        filtered.map((tool) =>
          el('li', {}, [
            el(
              'a',
              {
                class: `list-row${tool.case === detail?.case ? ' is-active' : ''}`,
                href: `#tools/${tool.case}`,
                on: {
                  click: (event) => {
                    event.preventDefault();
                    state.selected = tool.case;
                    go('tools', tool.case);
                  }
                }
              },
              [
                el('span', { class: 'row-top' }, [
                  el('span', { class: 'row-name', text: tool.name }),
                  tool.licenceGated ? tag('licence-gated', 'high') : tag(tool.status, 'plain')
                ]),
                el('span', { class: 'row-meta', text: `${tool.status} · ${tool.source} · ${tool.case}` })
              ]
            )
          ])
        )
      ),
      el('div', { class: 'detail' }, detail ? [toolDetail(detail)] : [el('p', { class: 'empty', text: 'No tool matches this search.' })])
    ])
  ]);
}

function toolDetail(tool: Tool): HTMLElement {
  const entry = data.cases.find((item) => item.id === tool.case);
  return el('article', { class: 'panel' }, [
    el('div', { class: 'panel-head' }, [
      el('div', {}, [
        el('h2', { class: 'panel-title', text: tool.name }),
        el('p', { class: 'muted', text: `listed as “${tool.listedAs}”` })
      ]),
      tool.licenceGated ? tag('licence-gated', 'high') : tag(tool.status, 'plain')
    ]),
    el('dl', { class: 'facts' }, [
      el('dt', { text: 'Status' }),
      el('dd', { text: tool.status }),
      el('dt', { text: 'Source' }),
      el('dd', { text: tool.source }),
      el('dt', { text: 'Case' }),
      el('dd', {}, [el('a', { class: 'link', href: `#cases/${tool.case}`, text: tool.case })]),
      el('dt', { text: 'Aliases' }),
      el('dd', { text: tool.aliases.join(', ') })
    ]),
    ...(entry ? [card('The request', [el('p', { text: entry.intent })])] : []),
    ...(tool.control
      ? [
          card('What would detect it', [bullets(tool.control.detect)]),
          card('What would harden it', [bullets(tool.control.harden)]),
          el('p', { class: 'muted' }, [
            el('span', { text: 'ATT&CK: ' }),
            el('span', { class: 'mono', text: tool.control.mitre.join(', ') })
          ]),
          el('p', { class: 'card-note', text: tool.control.note })
        ]
      : [el('p', { class: 'empty', text: 'No control recorded for this case.' })])
  ]);
}

function blueView(): HTMLElement {
  const categories = unique(data.blueTools.map((tool) => tool.category));
  return el('div', { class: 'stack' }, [
    card(
      'Platforms',
      [
        el('p', {
          class: 'muted',
          text: `${data.counts.blueTools} telemetry, SIEM, EDR, NDR, DFIR, intel and response platforms.`
        }),
        ...categories.map((category) =>
          el('div', { class: 'group' }, [
            el('h4', { class: 'group-title', text: category }),
            el(
              'div',
              { class: 'cards' },
              data.blueTools
                .filter((tool) => tool.category === category)
                .map((tool) =>
                  el('article', { class: 'mini' }, [
                    el('div', { class: 'mini-head' }, [el('h5', { text: tool.name }), tag(tool.licence, 'plain')]),
                    el('p', { class: 'muted small', text: `Covers ${tool.techniques.join(', ')}` }),
                    el('ul', { class: 'bullets small' }, tool.brings.map((item) => el('li', { text: item })))
                  ])
                )
            )
          ])
        )
      ],
      'Readiness needs one of these watching each technique; a platform that lists a technique without a rule is still a gap.'
    ),
    card(
      'First-hour playbooks',
      data.playbooks.map((playbook) =>
        el('details', { class: 'playbook' }, [
          el('summary', {}, [
            el('span', { class: 'mono', text: playbook.technique }),
            el('span', { text: ` ${playbook.title}` })
          ]),
          el('div', { class: 'playbook-body' }, [
            el('h4', { text: 'First hour' }),
            bullets(playbook.first_hour),
            el('h4', { text: 'Collect' }),
            bullets(playbook.collect),
            el('h4', { text: 'Escalate if' }),
            bullets(playbook.escalate_if)
          ])
        ])
      ),
      `${data.counts.playbooks} techniques, one response each.`
    )
  ]);
}

function payloadsView(): HTMLElement {
  const classes = unique(data.payloads.map((fixture) => fixture.class));
  return el('div', { class: 'stack' }, [
    el('p', {
      class: 'notice',
      text:
        'These strings are inert test fixtures. Each one only makes a marker appear. They are shown as text, ' +
        'never executed, and they exist so a detector can be replayed against a known shape.'
    }),
    ...classes.map((kind) => {
      const fixtures = data.payloads.filter((fixture) => fixture.class === kind);
      return card(
        `${kind} — ${fixtures.length}`,
        fixtures.map((fixture) =>
          el('details', { class: 'fixture' }, [
            el('summary', {}, [
              el('code', { class: 'id', text: fixture.id }),
              el('span', { class: 'muted', text: ` ${fixture.context} · ${fixture.transport}` })
            ]),
            el('dl', { class: 'facts' }, [
              el('dt', { text: 'Sink' }),
              el('dd', { text: fixture.sink }),
              el('dt', { text: 'Payload' }),
              el('dd', {}, [el('code', { class: 'payload', text: fixture.payload })]),
              el('dt', { text: 'Marker' }),
              el('dd', { text: fixture.marker }),
              el('dt', { text: 'Detector' }),
              el('dd', { text: fixture.detector ?? 'none — blind spot' }),
              el('dt', { text: 'Why' }),
              el('dd', { text: fixture.why })
            ]),
            ...(fixture.blind ? [el('p', { class: 'card-note', text: `Blind because: ${fixture.blind}` })] : [])
          ])
        )
      );
    })
  ]);
}

/* ---------------------------------------------------------------- controls */

function filters(selects: HTMLElement[], shown: number, total: number): HTMLElement {
  const input = el('input', { class: 'search', type: 'search', placeholder: 'Search…', value: state.query });
  input.setAttribute('aria-label', 'Search');
  input.addEventListener('input', () => {
    state.query = (input as HTMLInputElement).value;
    render();
  });
  return el('div', { class: 'filters' }, [input, ...selects, el('span', { class: 'count', text: `${n(shown)} of ${n(total)}` })]);
}

function selectFilter(key: 'category' | 'severity', anyLabel: string, values: string[]): HTMLElement {
  const node = el('select', { class: 'select' }, [
    el('option', { value: 'all', text: anyLabel }),
    ...values.map((value) => el('option', { value, text: value }))
  ]);
  const field = node as HTMLSelectElement;
  field.value = state[key];
  field.addEventListener('change', () => {
    state[key] = field.value;
    state.selected = null;
    render();
  });
  return node;
}

/* ------------------------------------------------------------------- start */

window.addEventListener('hashchange', () => {
  readHash();
  render();
});
readHash();
render();
