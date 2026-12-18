// Links remain visible without JavaScript, including on the offline printables.
const menu = document.querySelector('.menu-toggle')
if (menu) {
  const nav = menu.closest('nav')
  const links = nav.querySelector('.nav-links')
  const toggle = open => {
    menu.setAttribute('aria-expanded', String(open))
    links.classList.toggle('open', open)
  }
  nav.classList.add('collapsible')
  menu.addEventListener('click', () => toggle(!links.classList.contains('open')))
  document.addEventListener('click', e => { if (!nav.contains(e.target)) toggle(false) })
  nav.addEventListener('keydown', e => {
    if (e.key === 'Escape' && links.classList.contains('open')) {
      toggle(false)
      menu.focus()
    }
  })
  nav.addEventListener('focusout', e => { if (e.relatedTarget && !nav.contains(e.relatedTarget)) toggle(false) })
}

// Keep a screenshot in the desktop tour when the current step is tapped again.
for (const heading of document.querySelectorAll('.tour summary')) {
  heading.addEventListener('click', event => {
    if (heading.parentElement.open && matchMedia('(min-width: 741px)').matches) event.preventDefault()
  })
}
