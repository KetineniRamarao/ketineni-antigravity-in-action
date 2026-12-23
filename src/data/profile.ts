import type { BuildingDef, ProfileData } from '../types/world';

/**
 * Portfolio & World Configuration for "Ketineni Antigravity in Action".
 *
 * Populated directly from Ketineni Ramarao's LinkedIn profile:
 * https://www.linkedin.com/in/ketineni/
 *
 * PRIVACY NOTE:
 * Private contact details (home street address, personal phone number,
 * birthday, and personal email) are intentionally omitted from this public
 * codebase. Add a public email or GitHub URL below whenever you'd like them
 * shown on the Signal Relay card and Portfolio drawer.
 */
export const PROFILE_DATA: ProfileData = {
  name: 'Ketineni Ramarao',
  handle: 'ketineni',
  headline:
    'I’ve laid carpet, driven cold chain, presented to Principal Secretaries and delivered biryani for research. Now building a vertically integrated cloud kitchen.',
  location: 'Greater Hyderabad Area',
  bio:
    'A cross-disciplinary strategist with a foundation in marketing, data, and behavioral insight, working at the intersection of systems thinking and execution. Across 14 roles spanning government tech contracts, renewable energy, analytics, SaaS, customer operations, Australian trades, cold-chain logistics, and live events, one lesson stands out: most business challenges aren’t technical — they’re structural. Now shifting gears to build a vertically integrated cloud kitchen and share frameworks that help people operate better in complex environments.',
  avatarTagline: 'Systems Thinker · Field Researcher · Cloud Kitchen Builder',
  links: {
    linkedin: 'https://www.linkedin.com/in/ketineni/',
    github: 'https://github.com/KetineniRamarao',
    behance: 'https://www.behance.net/gallery/258166021/KERF-Pen-Design-Concept',
    // Optional public links — uncomment to display on Signal Relay & Portfolio Drawer:
    // email: 'your-public-email@example.com',
    // website: 'https://your-site.dev',
  },

  // All 14 LinkedIn Experience roles + 4 Education chapters (zero fabricated entries)
  experience: [
    {
      role: 'Project Manager | Government Contracts, Data & Policy',
      org: 'Univissta Softech solutions & Ketineni Digitals (Self-employed)',
      period: 'Jan 2014 – Present · 13 yrs',
      summary:
        'Family software firm operating across public and private contracts at serious scale — my long-running education in how governments, large institutions, and public tenders really work.',
      highlights: [
        'Supported deduplication of Indian electoral voter rolls — democratic infrastructure where every record is a vote.',
        'Worked on a state education initiative in Himachal Pradesh and software delivery for government departments.',
        'Presented to Principal Secretaries and heads of state IT departments on policy, systems, and governance.',
      ],
    },
    {
      role: 'Delivery Partner: Zomato, Swiggy & Uber | Founder Research for a Cloud Kitchen Build',
      org: 'Zomato (Part-time · Hyderabad)',
      period: 'May 2026 – Jul 2026 · 3 mos',
      summary:
        'Skipped the market research report and rode the routes instead — deliberate bottom-of-the-stack groundwork for building a vertically integrated cloud kitchen and delivery operation.',
      highlights: [
        'Mapped real unit economics: average orders per day, genuine rider earnings after fuel and wait time, and platform cuts.',
        'Studied cloud kitchen packaging discipline, ticket times, food survival on the road, and where margins leak.',
        'Observed real customer behavior across family dinners and 1am solo orders firsthand.',
      ],
    },
    {
      role: 'Marketing & Communications Lead | Renewable Energy',
      org: 'Fourth Partner Energy (Part-time · Hyderabad)',
      period: 'Sep 2023 – Feb 2024 · 6 mos',
      summary:
        'Marketing & Communications Specialist at a VC-funded solar and wind renewable energy firm — operated like a founder obsessed with high-leverage output.',
      highlights: [
        'Regularly delivered the workload of 5–8 people and helped unblock adjacent teams across the office.',
        'Introduced self-funded AI tools for "contraband productivity" to ship campaigns and comms faster.',
        'Learned venture fundraising mechanics, BD, marketing budgets, and energy policy up close.',
      ],
    },
    {
      role: 'Marketing Analyst | Analytics, Operations & Management',
      org: 'TechIntelli Solutions (Freelance · Hyderabad)',
      period: 'Jan 2022 – Aug 2023 · 1 yr 8 mos',
      summary:
        'Cross-functional analyst running dashboards, operations, organizing, and management in parallel with completing a Master’s degree.',
      highlights: [
        'Used Tableau, SQL, Google Analytics, Salesforce, and SEMrush to uncover what actually drove pipeline.',
        'Led cross-channel work across social, email, paid media, blog strategy, and on-site optimization.',
        'Discovered analysts who also run operations learn why metrics move — not just what moved.',
      ],
    },
    {
      role: 'Marketing Manager | Event Management SaaS ($2K–$10K Deals)',
      org: 'EventTitans (Freelance · Remote)',
      period: 'Jan 2023 – Mar 2023 · 3 mos',
      summary:
        'Marketed an event management SaaS platform ($2K–$10K deals) while watching AI rapidly reshape traditional CRMs, event pages, and software stacks.',
      highlights: [
        'Distinguished features buyers genuinely valued from invoice-padding bloat using real live-event crew experience.',
        'Recognized how AI disrupts slow incumbents — while human relationships and trust stay irreplaceable.',
        'Refused vanity theatre like bought likes/views; sparked the decision to build my own company.',
      ],
    },
    {
      role: 'Customer Service Associate | Consumer Psychology & LTV',
      org: 'Amazon (Full-time · Remote, Hyderabad)',
      period: 'Jun 2020 – Feb 2021 · 9 mos',
      summary:
        'Turned a COVID-era role inside a global giant into a live classroom in consumer psychology, return rates, lifetime value, and KPI incentives.',
      highlights: [
        'Read full customer order history, return patterns, and LTV inside strict two-minute handle-time windows.',
        'Learned why poorly tuned metrics can quietly work against a company’s stated purpose.',
        'Saw end-to-end custom-built internal systems, escalation paths, and logistics reputation math at scale.',
      ],
    },
    {
      role: 'Maintenance Contracting | Gig Work to Million-Dollar Subcontract',
      org: 'Shining Sydney (Self-employed · Sydney)',
      period: 'Oct 2017 – May 2019 · 1 yr 8 mos',
      summary:
        'Two years of relentless trade and maintenance contracting across Sydney that organically attracted a contractor offering a million-dollar subcontract.',
      highlights: [
        'Learned how large contracts get structured, sliced, and subcontracted across every layer.',
        'Saw why capital equipment is leverage: without machines you sell hours; with them you sell capacity.',
        'Proved being visible and reliable on site wins work no cold proposal ever will.',
      ],
    },
    {
      role: 'Logistics Coordinator | Cold-Chain Last Mile',
      org: 'HelloFresh, Marley Spoon & The Meat Co (Self-employed · Sydney)',
      period: 'May 2017 – Mar 2019 · 1 yr 11 mos',
      summary:
        '4 AM cold-chain last-mile deliveries consolidating competing meal-kit brands on single optimised runs across Sydney before sunrise.',
      highlights: [
        'Mastered cold-chain temperature discipline — break the chain and you deliver a refund, not food.',
        'Balanced separate contracts, route sequencing, fixed delivery windows, and multi-client priority calls.',
        'Built lasting respect for unglamorous operations that determine whether promises actually arrive.',
      ],
    },
    {
      role: 'Live Event Setup Crew | Stage Builder & Carpet Tactician',
      org: 'Sydney Showground (Freelance · Sydney)',
      period: 'Sep 2016 – Dec 2018 · 2 yrs 4 mos',
      summary:
        'Physical backbone of massive exhibitions and shows — loading heavy gear, building stages, fitting stall panels, and laying precision carpet tiles overnight.',
      highlights: [
        'Worked with multicultural crews under relentless "gates open in an hour" live-event deadlines.',
        'Learned seam-level precision from 60+ year-old veterans — red-carpet magic is 95% unseen prep.',
        'Built operational stamina, venue logistics instincts, and respect for crews behind the applause.',
      ],
    },
    {
      role: 'Professional Party Referee | Venue Security & Crowd Diplomacy',
      org: 'Merivale (Self-employed · Sydney)',
      period: 'Aug 2018 · 1 mo',
      summary:
        'Maintained calm between "great night out" and chaos — pattern recognition, de-escalation, and saying "Mate, it’s time to head home."',
      highlights: [
        'Spotted trouble from 50 metres away and peacefully defused confrontations before they escalated.',
        'Performance review: "No punches thrown by me. Plenty avoided by everyone else."',
      ],
    },
    {
      role: 'Professional Stage Builder | Major Venue Production',
      org: 'Accor Stadium (Self-employed · Sydney)',
      period: 'Oct 2017 – Dec 2017 · 3 mos',
      summary:
        'Moved tonnes of equipment and built concert-grade stages for headline acts while adapting to nonstop last-minute production plan changes.',
      highlights: [
        'Translated "one tiny change" and "final_final_v12_REAL_FINAL.pdf" into live-ready stages on deadline.',
        'Delivered the heavy lifting behind the spectacle and cleared out before the confetti fell.',
      ],
    },
    {
      role: 'Culinary Asset Sanitation Specialist',
      org: 'The Star Sydney (Self-employed · Sydney)',
      period: 'Sep 2017 – Oct 2017 · 2 mos',
      summary:
        'High-capacity commercial kitchen warewashing and peak-hour turnaround supporting five-star hospitality chefs at full throttle.',
      highlights: [
        'Optimized plate, cookware, and cutlery recovery cycles under intense peak dinner rushes.',
        'Kept a 100% hygiene record — proving every five-star meal depends on disciplined back-of-house ops.',
      ],
    },
    {
      role: 'Facilities Optimization Engineer | Level 8 Mopping Specialist™',
      org: 'International Convention Centre Sydney (ICC Sydney)',
      period: 'May 2017 – Aug 2017 · 4 mos',
      summary:
        'High-traffic convention centre operations spanning industrial floor care, glass precision, waste sorting, and spotless rapid-turnaround venues.',
      highlights: [
        'Maintained slip-resistant walkways, gleaming glass, and high-traffic halls on tight turnaround schedules.',
        'Turned unglamorous maintenance work into pride in standards, reliability, and speed.',
      ],
    },
    {
      role: 'Direct Marketing Distribution Specialist | Field Analytics',
      org: 'Jim’s Mowing Australia (Self-employed · Sydney)',
      period: 'Jan 2017 – Apr 2017 · 4 mos',
      summary:
        'Direct-response physical advertising on foot — tracking real flyer drops to call-backs, lead conversion, and cost per lead with no dashboard to hide behind.',
      highlights: [
        'Learned visual hierarchy, contrast, and two-second CTA clarity where ineffective flyers hit the bin.',
        'Measured real offline funnel efficiency: drops → calls → cost per lead vs. digital ads.',
        'Walked 30–40 km/day over several months and lost 30 kg — the most visible KPI of my life.',
      ],
    },
    // Education
    {
      role: 'Education · Public Relations, Advertising & Applied Communication',
      org: 'Coursera',
      period: 'May 2022 – Jan 2023',
      summary: 'Cleared with Merit — focused on PR, advertising, and applied communications strategy.',
      highlights: ['Grade: Cleared with Merit'],
    },
    {
      role: 'Education · Masters in Commerce (Business / Managerial Economics)',
      org: 'Acharya Nagarjuna University',
      period: 'Jun 2020 – Jun 2022',
      summary:
        'Completed Master’s degree with Distinction after initially dropping out — a milestone in resilience, research, data analysis, and project management.',
      highlights: ['Grade: Distinction', 'Active in academic writing, e-commerce, and thesis research'],
    },
    {
      role: 'Education · Master of Banking and Finance',
      org: 'Macquarie Business School (Sydney)',
      period: 'Aug 2016 – Aug 2017',
      summary:
        'Dropped out with Honor and Integrity while diving deeply into Australian industry, campus life, and cross-cultural mentoring.',
      highlights: ['Active across Literary, Historical, Culinary, Theatre, Arts, Writing & Sustainability clubs'],
    },
    {
      role: 'Education · Bachelor of Commerce (BCom)',
      org: 'Badruka College Of Commerce',
      period: 'Jun 2013 – Jun 2016',
      summary:
        'Graduated with Distinction while sharpening strategic thinking through public speaking, chess, table tennis, and academic research writing.',
      highlights: ['Grade: Distinction', 'Wrote theses for fellow professors'],
    },
  ],

  projects: [
    {
      title: 'Vertically Integrated Cloud Kitchen',
      tagline: 'First-principles food & last-mile delivery venture (In Research & Build)',
      tech: ['Unit Economics', 'Cold Chain', 'Field Research', 'Restaurant Ops'],
      summary:
        'Building a vertically integrated cloud kitchen and delivery operation informed directly by months riding Zomato, Swiggy, and Uber routes in Hyderabad plus cold-chain experience in Sydney.',
      impact: 'Grounded in live rider earnings, packaging survival, order timing, and real margin-leak discovery',
    },
    {
      title: 'KERF — Pen Design Concept',
      tagline: 'Industrial & product design concept published on Behance',
      tech: ['Product Design', 'Brand Concept', 'Visual Identity', 'Behance'],
      summary:
        'Original industrial pen design concept exploring form, precision craft, and tactile brand presentation.',
      impact: 'Published Nov 2026 on Behance',
      url: 'https://www.behance.net/gallery/258166021/KERF-Pen-Design-Concept',
    },
    {
      title: 'SHEARLINE — Brand Identity & Web Design',
      tagline: 'Full brand identity and web experience showcase on Behance',
      tech: ['Brand Identity', 'Web Design', 'UI/UX', 'Behance'],
      summary:
        'End-to-end brand identity system and modern web design concept crafted with sharp visual hierarchy.',
      impact: 'Published Nov 2026 on Behance',
      url: 'https://www.behance.net/gallery/258161451/SHEARLINE-Brand-Identity-Web-Design',
    },
    {
      title: 'Ketineni Antigravity in Action',
      tagline: 'Interactive 3D Three.js Portfolio World & 6 Playable Mini-Games',
      tech: ['TypeScript', 'Three.js', 'WebGL', 'Web Audio API', 'Vite'],
      summary:
        'Transforms a 14-role cross-disciplinary career into an explorable floating-island 3D world with six custom landmarks, procedural sound effects, radar fast-travel, and six playable mini-games.',
      impact: 'Zero external 3D/audio assets — 100% live interactive web portfolio',
    },
  ],

  skills: [
    { name: 'Agentic AI & Gemini', category: 'AI & Cloud', level: 96, icon: '🤖' },
    { name: 'Google Cloud & Vertex AI', category: 'AI & Cloud', level: 90, icon: '☁️' },
    { name: 'Replit Agent (Top 1%)', category: 'AI & Build', level: 98, icon: '⚡' },
    { name: 'HeyGen Video Agent (Top 5%)', category: 'AI & Media', level: 94, icon: '🎬' },
    { name: 'Tableau, SQL & BI', category: 'Analytics', level: 88, icon: '📊' },
    { name: 'Google Analytics & Ads', category: 'Analytics', level: 92, icon: '📈' },
    { name: 'HubSpot RevOps & CRM', category: 'Growth', level: 90, icon: '🧲' },
    { name: 'SEO & Digital Marketing', category: 'Growth', level: 92, icon: '🎯' },
    { name: 'Cold-Chain & Supply Chain', category: 'Operations', level: 93, icon: '🧊' },
    { name: 'Cloud Kitchen & Rest. Ops', category: 'Operations', level: 91, icon: '🍱' },
    { name: 'Gov. Relations & Policy', category: 'Strategy', level: 89, icon: '🏛️' },
    { name: 'Live Events & Stage Ops', category: 'Execution', level: 92, icon: '🎪' },
  ],

  innovations: [
    {
      title: 'Top 1% Power User — Replit Agent',
      area: 'Agentic Software Development',
      summary:
        'Directs AI coding agents across multi-step production build sessions to architect, generate, and refine full-stack web apps.',
      status: 'Top 1% Globally',
    },
    {
      title: 'Top 5% Power User — HeyGen Video Agent',
      area: 'Generative Video & Storytelling',
      summary:
        'Builds scripted presenter videos through iterative conversational prompt refinement and plan edits.',
      status: 'Top 5% Globally',
    },
    {
      title: 'Enterprise AI Agents with Gemini & Vertex AI',
      area: 'Google Cloud Certified (2026)',
      summary:
        'Hands-on Google Cloud credentials in Prompt Design in Vertex AI, Compute Engine Fundamentals, and Enterprise AI Agents grounded in secure data stores.',
      status: 'Credly Verified · 2026',
    },
    {
      title: 'Voice-First Prompting & Modern AI Stack',
      area: 'Creative & Builder Workflows',
      summary:
        'Uses Wispr Flow (voice prompts for ChatGPT, Claude & Cursor), Base44 (full-stack apps + GitHub sync), Magic Patterns (UI generation), Air (DAM), HubSpot, beehiiv, and Buffer.',
      status: 'Daily Stack',
    },
    {
      title: 'Bottom-of-Stack Cloud Kitchen Research',
      area: 'Operational Venture Building',
      summary:
        'Replaced armchair decks with real delivery shifts across Zomato, Swiggy, and Uber to design a leak-free, vertically integrated kitchen model.',
      status: 'Active Build · 2026',
    },
  ],

  achievements: [
    {
      title: 'Community Builder Award',
      metric: 'City of Parramatta · 2021',
      detail:
        'Honored by the City of Parramatta (associated with Sydney Showground) for fostering unity, inclusion, and positive community growth.',
    },
    {
      title: 'University Mentor Award',
      metric: 'Macquarie University · 2020',
      detail:
        'Recognized for mentoring incoming students, helping them navigate campus resources and thrive academically and socially.',
    },
    {
      title: 'Global Financial Analyst Award',
      metric: 'AIESEC · Mauritius · 2015',
      detail:
        'Led financial awareness campaigns for small businesses in Mauritius and raised significant funds for the local NGO "Will Fly".',
    },
    {
      title: '13 Verified Industry Certifications',
      metric: 'Google · Credly · HubSpot · Canva · LinkedIn',
      detail:
        'Vertex AI Prompt Design, Enterprise AI Agents with Gemini, Google Cloud Compute Engine, HubSpot RevOps, Canva for Work, Google Analytics/Ads/Authorized Buyers API/Mobile UX/GMB, and 3 LinkedIn Marketing certs.',
    },
    {
      title: 'Walking 30–40 km/day Transformation',
      metric: '−30 kg Personal KPI',
      detail:
        'Turned physical flyer distribution in Sydney (Jim’s Mowing) into a masterclass in direct-response analytics, endurance, and losing 30 kg.',
    },
    {
      title: '4 Community Volunteering Missions',
      metric: 'WaterAid · Blue Cross · MAD · AIESEC',
      detail:
        'Fundraiser (WaterAid), dog-shelter caregiver (Blue Cross of Hyderabad), rural Telangana English teacher (Make A Difference), and NGO financial advisor (AIESEC Mauritius).',
    },
  ],

  contactNote:
    'Connect on LinkedIn at linkedin.com/in/ketineni/ or explore design concepts on Behance (KERF & SHEARLINE). Private phone, street address, birthday, and email are kept out of this public repo for privacy.',
};

/**
 * Six themed buildings arranged in a balanced 34-unit hexagon around the
 * central Antigravity Plaza at (0, 0, 0).
 */
export const BUILDINGS: readonly BuildingDef[] = [
  {
    id: 'hq-tower',
    name: 'HQ Tower',
    subtitle: '14 Jobs & Career Spire',
    icon: '🏢',
    miniGameTitle: 'Career Ascent',
    miniGameTagline: 'Stack antigravity decks floor by floor to unlock Ketineni’s career journey.',
    badgeTitle: 'Visionary Architect',
    themeColor: '#38bdf8',
    accentColor: '#818cf8',
    position: { x: 0, y: 0, z: -34 },
    radius: 6,
    portfolioSection: 'about',
  },
  {
    id: 'code-forge',
    name: 'Code Forge',
    subtitle: 'Ventures & Design Foundry',
    icon: '⚒️',
    miniGameTitle: 'Bug Blaster',
    miniGameTagline: 'Blast incoming bugs and catch golden deploys to unlock KERF, SHEARLINE & Cloud Kitchen.',
    badgeTitle: 'Forge Master',
    themeColor: '#f97316',
    accentColor: '#fbbf24',
    position: { x: 29.5, y: 0, z: -17 },
    radius: 6,
    portfolioSection: 'projects',
  },
  {
    id: 'skill-lab',
    name: 'Skill Lab',
    subtitle: '56 Skills & AI Stack Dome',
    icon: '🧬',
    miniGameTitle: 'Neural Sync',
    miniGameTagline: 'Pair matching tech, AI, analytics, and ops skill nodes before the timer runs out.',
    badgeTitle: 'Stack Alchemist',
    themeColor: '#a855f7',
    accentColor: '#22d3ee',
    position: { x: 29.5, y: 0, z: 17 },
    radius: 6,
    portfolioSection: 'skills',
  },
  {
    id: 'observatory',
    name: 'Innovation Observatory',
    subtitle: 'Agentic AI & Cloud Kitchen Lab',
    icon: '🔭',
    miniGameTitle: 'Orbital Drift',
    miniGameTagline: 'Slingshot around gravity wells to gather Top 1% AI & founder research insight orbs.',
    badgeTitle: 'Cosmic Researcher',
    themeColor: '#6366f1',
    accentColor: '#e879f9',
    position: { x: 0, y: 0, z: 34 },
    radius: 6,
    portfolioSection: 'innovation',
  },
  {
    id: 'trophy-arena',
    name: 'Trophy Arena',
    subtitle: 'Awards, 13 Certs & Impact',
    icon: '🏆',
    miniGameTitle: 'Pulse Arena',
    miniGameTagline: 'Dash through energy waves to collect honors, certs, and volunteering milestones.',
    badgeTitle: 'Arena Champion',
    themeColor: '#eab308',
    accentColor: '#f43f5e',
    position: { x: -29.5, y: 0, z: 17 },
    radius: 6.5,
    portfolioSection: 'achievements',
  },
  {
    id: 'signal-relay',
    name: 'Signal Relay',
    subtitle: 'LinkedIn & Behance Hub',
    icon: '📡',
    miniGameTitle: 'Beam Router',
    miniGameTagline: 'Rotate orbital relay mirrors to route the laser and open Ketineni’s contact hub.',
    badgeTitle: 'Signal Envoy',
    themeColor: '#10b981',
    accentColor: '#38bdf8',
    position: { x: -29.5, y: 0, z: -17 },
    radius: 5.5,
    portfolioSection: 'contact',
  },
] as const;
