import re

p = 'src/components/v9/Sections.astro'
s = open(p).read()

CTA_BLOCK = """                {section.cta ? (
                  <a
                    href={ctaLink(section.cta).href}
                    class={ctaLink(section.cta).cls}
                    target={ctaLink(section.cta).external ? '_blank' : undefined}
                    rel={ctaLink(section.cta).external ? 'noopener noreferrer' : undefined}
                  >
                    {ctaLink(section.cta).label} <span aria-hidden="true">↗</span>
                  </a>
                ) : null}"""

ECO = """      case 'ecosystem-strip': {
        /* V12.1: the platform set renders as one compact row instead of six logo cards. */
        const platforms: V9Any[] = dataFor(content, section) ?? [];
        return (
          <section class="v121-eco" id={section.id}>
            <div class="wrap v121-eco-inner">
              <div class="v121-eco-label">
                {section.eyebrow ? <div class="eyebrow">{section.eyebrow}</div> : null}
                {section.title ? <h2 class="v121-eco-title">{section.title}</h2> : null}
                <p class="smallnote">{ui('logoStripNote')}</p>
              </div>
              <ul class="v121-eco-list">
                {platforms.map((platform) => {
                  const live = sourceIsLive(platform.url);
                  return (
                    <li>
                      {live ? (
                        <a
                          href={href(platform.url)}
                          target={isExternal(platform.url) ? '_blank' : undefined}
                          rel={isExternal(platform.url) ? 'noopener noreferrer' : undefined}
                        >
                          <strong>{platform.title}</strong>
                          {platform.tag ? <small>{platform.tag}</small> : null}
                        </a>
                      ) : (
                        <span>
                          <strong>{platform.title}</strong>
                          {platform.tag ? <small>{platform.tag}</small> : null}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        );
      }

      case 'teams-band': {
        /* V12.1: six-country band, one row per three countries, no member cards. */
        const limit = Number(section.limit ?? 6);
        const band = homeCountries(limit);
        return (
          <section class={`section v121-band${index % 2 ? ' white' : ''}`} id={section.id}>
            <div class="wrap">
              <div class="section-top">
                <div>
                  {section.eyebrow ? <div class="eyebrow">{section.eyebrow}</div> : null}
                  {section.title ? <h2>{section.title}</h2> : null}
                </div>
                {section.cta ? (
                  <a
                    href={ctaLink(section.cta).href}
                    class={ctaLink(section.cta).cls}
                    target={ctaLink(section.cta).external ? '_blank' : undefined}
                    rel={ctaLink(section.cta).external ? 'noopener noreferrer' : undefined}
                  >
                    {ctaLink(section.cta).label} <span aria-hidden="true">↗</span>
                  </a>
                ) : null}
              </div>
              {section.lead ? <p class="lead">{section.lead}</p> : null}
              <ul class="v121-band-row">
                {band.map((country) => {
                  const count = membersFor(country).length;
                  return (
                    <li>
                      <a class="v121-band-item" href={href(`/people/?country=${country.iso2}`)}>
                        <span class="v121-band-iso">{country.iso2}</span>
                        <span class="v121-band-name">{countryName(country, lang)}</span>
                        <span class="v121-band-count">
                          {count ? `${count} ${ui('memberCount')}` : ui('profilesPending')}
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
              {previewRosterActive() ? <p class="smallnote v121-band-note">{ui('previewNote')}</p> : null}
            </div>
          </section>
        );
      }

"""

AI_LAB = """      case 'ai-lab': {
        /* V12.1: six AI directions become one diagram + one expandable detail panel,
         * followed by the five-step pathway as a single compact row. */
        const steps: V9Any[] = section.steps ?? [];
        return (
          <section class={sectionClass(section, index)} id={section.id} data-ai-lab>
            <div class="wrap">
              {head}
              <div class="v121-lab">
                <div class="v121-lab-diagram">
                  <div class="v121-lab-centre">
                    <span>{ui('aiLabCentreLabel')}</span>
                    <strong>{section.centre || section.title}</strong>
                  </div>
                  {items.map((item, n) => (
                    <button
                      class="v121-lab-node"
                      type="button"
                      data-ai-node={n}
                      aria-selected={n === 0 ? 'true' : 'false'}
                      aria-controls={`${section.id}-panel-${n}`}
                    >
                      <span class="v121-lab-no">{String(n + 1).padStart(2, '0')}</span>
                      <span class="v121-lab-name">{item.title}</span>
                    </button>
                  ))}
                </div>
                <div class="v121-lab-detail">
                  {items.map((item, n) => (
                    <article
                      class="v121-lab-panel"
                      id={`${section.id}-panel-${n}`}
                      data-ai-panel={n}
                      hidden={n !== 0}
                    >
                      <div class="eyebrow">{String(n + 1).padStart(2, '0')}</div>
                      <h3>{item.title}</h3>
                      {item.body ? <p>{item.body}</p> : null}
                      {item.topics?.length ? (
                        <div class="tags">
                          {item.topics.map((topic: string) => (
                            <span class="tag">{topic}</span>
                          ))}
                        </div>
                      ) : null}
                      {item.cta ? (
                        <a
                          href={ctaLink(item.cta).href}
                          class={ctaLink(item.cta).cls}
                          target={ctaLink(item.cta).external ? '_blank' : undefined}
                          rel={ctaLink(item.cta).external ? 'noopener noreferrer' : undefined}
                        >
                          {ctaLink(item.cta).label} <span aria-hidden="true">↗</span>
                        </a>
                      ) : null}
                    </article>
                  ))}
                  <div class="v121-lab-dots" role="presentation">
                    {items.map((_item, n) => (
                      <button
                        type="button"
                        class={n === 0 ? 'is-active' : undefined}
                        data-ai-dot={n}
                        aria-label={`${String(n + 1).padStart(2, '0')}`}
                      ></button>
                    ))}
                  </div>
                </div>
              </div>
              {steps.length ? (
                <div class="v121-lab-steps">
                  {section.stepsEyebrow ? <div class="eyebrow">{section.stepsEyebrow}</div> : null}
                  <ol>
                    {steps.map((step, n) => (
                      <li>
                        <span class="v121-lab-stepno">{String(n + 1).padStart(2, '0')}</span>
                        <strong>{step.title}</strong>
                        {step.body ? <p>{step.body}</p> : null}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </div>
          </section>
        );
      }

"""

PLAIN = """      case 'principles-bar':
        return (
          <section class={`v121-principles${index % 2 ? ' white' : ''}`} id={section.id}>
            <div class="wrap">
              {head}
              <ul class="v121-principles-row">
                {items.map((item, n) => (
                  <li>
                    <span class="v121-principles-no">{String(n + 1).padStart(2, '0')}</span>
                    <h3>{item.title}</h3>
                    {item.body ? <p>{item.body}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        );

      case 'duo':
        return (
          <section class="v121-duo" id={section.id}>
            <div class="wrap">
              {head}
              <div class="v121-duo-grid">
                {items.map((item) => (
                  <article>
                    {item.eyebrow ? <div class="eyebrow">{item.eyebrow}</div> : null}
                    <h3>{item.title}</h3>
                    {item.body ? <p>{item.body}</p> : null}
                  </article>
                ))}
              </div>
            </div>
          </section>
        );

      case 'notes-row':
        return (
          <section class="v121-notes" id={section.id}>
            <div class="wrap">
              {head}
              <ul class="v121-notes-row">
                {items.map((item) => (
                  <li>
                    <h3>{item.title}</h3>
                    {item.body ? <p>{item.body}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        );

"""

# 1) ecosystem-strip + teams-band before logo-strip
a = "      case 'logo-strip': {"
assert a in s
s = s.replace(a, ECO + a, 1)

# 2) ai-lab before cards
b = "      case 'cards':\n      case 'ai-areas':"
assert b in s
s = s.replace(b, AI_LAB + b, 1)

# 3) principles-bar / duo / notes-row before flow
c = "      case 'flow':"
assert c in s
s = s.replace(c, PLAIN + c, 1)

# 4) sectionClass: alternate background for the new kinds too
old_sc = """const sectionClass = (section: V9Any, index: number, extra = '') =>
  ['section', extra, section.kind === 'cards' || section.kind === 'ai-areas' ? (index % 2 ? 'white' : '') : '']
    .filter(Boolean)
    .join(' ');"""
new_sc = """const sectionClass = (section: V9Any, index: number, extra = '') =>
  [
    'section',
    extra,
    section.kind === 'cards' || section.kind === 'ai-areas' || section.kind === 'ai-lab' ? (index % 2 ? 'white' : '') : '',
  ]
    .filter(Boolean)
    .join(' ');"""
if old_sc in s:
    s = s.replace(old_sc, new_sc, 1)
    print('sectionClass patched')

open(p, 'w').write(s)
print('inserted new kinds')
