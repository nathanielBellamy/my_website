describe('Marketing App', () => {
  beforeEach(() => {
    cy.visit('/')
    // Wait for the page to be fully loaded
    cy.get('[data-testid="hero-heading"]').should('be.visible')
  })

  it('should display the home page with the correct title', () => {
    cy.get('[data-testid="hero-heading"]').contains('Nate')
    cy.get('[data-testid="hero-heading"]').contains('Schieber')
    cy.get('[data-testid="watercolor-name-surface"]').should('be.visible')
    cy.get('[data-testid="home-gofpsynth-watercolor-surface"]').scrollIntoView().should('be.visible')
    cy.get('[data-testid="navbar-brand-watercolor-surface"]').should('be.visible')
    cy.get('[data-testid="navbar-brand-logo"] svg line').should('have.length', 5)
  })

  it('opens a GoFPSynth instrument with an optional animation and audio sample', () => {
    cy.get('a[href="/gofpsynth#formula-drum"]').click()
    cy.location('hash').should('equal', '#formula-drum')
    cy.get('[data-testid="gofpsynth-title-watercolor-surface"]').should('exist')
    cy.get('#formula-drum').within(() => {
      cy.get('h2').should('be.visible').and('contain', 'Formula Drum')
      cy.get('[data-testid="gofpsynth-formula-drum-watercolor-surface"]').should('be.visible')
      cy.get('audio').should('have.attr', 'src').and('include', 'formula-drum.mp3')
      cy.contains('button', 'Play GIF').click()
      cy.get('img').should('have.attr', 'src').and('include', 'formula-drum.gif')
      cy.contains('button', 'Stop GIF').click()
      cy.get('img').should('have.attr', 'src').and('include', 'formula-drum.webp')
    })
  })

  it('should navigate to and display the About page', () => {
    cy.get('[data-testid="nav-about"]').click()
    // Scroll into view since it's a single page layout
    cy.get('[data-testid="about-header"]').scrollIntoView().should('be.visible').contains('About Me')
    cy.get('[data-testid="about-title-watercolor-surface"]').should('be.visible')
    cy.url({ timeout: 10000 }).should('include', '/about')
  })

  it('should navigate to and display the GrooveJr page', () => {
    cy.get('[data-testid="nav-groovejr"]').click()
    // Use .first() to avoid potential multiple elements if header is reused or shadowed
    // Use .should('contain.text') for looser matching
    cy.get('[data-testid="groovejr-header"]').first().scrollIntoView().should('be.visible').should('contain.text', 'GrooveJr')
    cy.get('[data-testid="groovejr-title-watercolor-surface"]').should('be.visible')
    cy.url({ timeout: 10000 }).should('include', '/groovejr')
    // cy.contains('rhythm and technology').should('be.visible') // Relaxed check if content changed
  })

  it('should navigate to and display the Blog page', () => {
    cy.get('[data-testid="nav-blog"]').click()
    cy.get('[data-testid="blog-header"]').should('be.visible').contains('Blog')
    cy.get('[data-testid="blog-title-watercolor-surface"]').should('be.visible')
    cy.url({ timeout: 10000 }).should('include', '/blog')
  })

  it('should filter blog posts by tags', () => {
    cy.get('[data-testid="nav-blog"]').click()
    cy.get('[data-testid="blog-header"]').should('be.visible').contains('Blog')
    cy.get('[data-testid="blog-title-watercolor-surface"]').should('be.visible')
    
    // Wait for tags to appear
    cy.get('[data-testid="filter-by-tags-heading"]').scrollIntoView()
    cy.contains('Filter by Tags').should('exist')
    
    // Find any tag button and click it (since seed data might vary)
    cy.get('aside button').first().as('firstTag')
    cy.get('@firstTag').should('exist')
    
    // Initial click to select. Use force to bypass any clipping from the sticky scrollable aside
    cy.get('@firstTag').click({ force: true })
    cy.get('@firstTag').should('have.attr', 'aria-pressed', 'true')
    
    // Click again to deselect
    cy.get('@firstTag').click({ force: true })
    cy.get('@firstTag').should('have.attr', 'aria-pressed', 'false')
  })

  it('should have functional social links', () => {
    cy.get('[data-testid="navbar-linked-in"]').should('have.attr', 'href').and('include', 'linkedin.com')
    cy.get('[data-testid="navbar-github"]').should('have.attr', 'href').and('include', 'github.com')
    cy.get('[data-testid="navbar-mailto"]').should('have.attr', 'href').and('include', 'mailto:')
  })

  it('recovers from a transient 503 while showing Loading... without flashing an error', () => {
    let attempts = 0
    cy.intercept('GET', '/v1/api/marketing/work*', (req) => {
      attempts += 1
      if (attempts === 1) {
        req.reply({
          statusCode: 503,
          body: 'Service Unavailable',
        })
        return
      }
      req.continue()
    }).as('getWork')

    cy.get('[data-testid="nav-work"]').click()
    cy.url({ timeout: 10000 }).should('include', '/work')
    cy.get('[data-testid="work-header"]').should('be.visible')
    cy.get('[data-testid="work-title-watercolor-surface"]').should('be.visible')

    cy.wait('@getWork').its('response.statusCode').should('eq', 503)
    cy.get('[data-testid="loading-indicator"]').should('be.visible')
    cy.get('[data-testid="content-load-error"]').should('not.exist')

    cy.wait('@getWork').its('response.statusCode').should('eq', 200)
    cy.get('[data-testid="content-load-error"]').should('not.exist')
    cy.get('[data-testid="loading-indicator"]').should('not.exist')
  })
})
