const notes=`Argument and evidence|Align the manuscript sections
Question and design|Validate the research approach
Direct and indirect pathways|Moderation changes a relationship
Observed points and fitted line|Residuals measure prediction error
Conceptual exposure field|Not a measured pollution map
Capabilities and analytics|Test relationships empirically
Thesis chapters|Maintain a coherent argument
Theory and mechanism|State boundary conditions
Missing evidence|Convert uncertainty into a question
Overlapping contributions|Explain what is genuinely new
Measurable objective|Align question and method
Competing hypotheses|Evidence determines inference
Illustrative distribution|Assess variation and uncertainty
Narrative evidence|Interpret meaning in context
Integrate evidence|Explain convergence and divergence
Documents and records|Check provenance
Search and screen|Record inclusion decisions
Screening and inclusion|Report exclusions transparently
Citation network|Interpret clusters cautiously
Response scales|Pilot for clarity
Population and sample|Assess selection bias
Precision and offset|Reliability is not validity
Indicators and constructs|Separate measurement and structure
Resampling|Report uncertainty
Conditional slopes|Compare moderator levels
Units over time|Account for dependence
Alternative trajectories|Check model diagnostics
Inputs and outputs|Evaluate unseen data
Visual encodings|Choose meaningful scales
Estimates and uncertainty|Precision is not significance
Draft and revise|Support claims with evidence
Condense the argument|Include aim, method and findings
Author and source|Check original publication
Persistent identifiers|Verify metadata
Benefits and risks|Protect participants
Traceable workflow|Record code and data
Journal scope|Verify fit
Indexing services|Check official coverage
Submission package|Follow journal requirements
Independent review|Address evidence and reasoning
Comment and response|Identify manuscript changes
Research roles|Define responsibilities
Forecast and evaluation|Compare a held-out baseline
Temperature monitoring|Track excursions
Transport operations|Compare fuel and reliability
Port connectivity|Assess delays and food loss`.split('\n').map(s=>s.split('|'));
function decorate(){const plate=document.querySelector('.expo .plate');if(!plate||plate.dataset.enhanced)return;const id=Number(plate.dataset.plate);if(!notes[id])return;plate.dataset.enhanced='true';const figure=plate.closest('figure');figure.classList.add('sb9-art');figure.dataset.motion=String(id%6);const frame=document.createElementNS('http://www.w3.org/2000/svg','g');frame.setAttribute('class','sb9-frame');frame.innerHTML='<rect x="8" y="8" width="584" height="374" rx="14" stroke="currentColor" stroke-opacity=".18"/><path d="M8 52V8H52M548 8H592V52M8 338V382H52M548 382H592V338" stroke="var(--tone)" stroke-width="3"/><path class="sb9-scan" d="M20 18H580" stroke="var(--tone)" stroke-width="2"/>';plate.prepend(frame);const panel=document.createElement('div');panel.className='sb9-reading';notes[id].forEach((n,i)=>{const item=document.createElement('div');const label=document.createElement('small');label.textContent=i?'INTERPRETATION':'READ THE FIGURE';const content=document.createElement('span');content.textContent=n;item.append(label,content);panel.append(item)});figure.querySelector('figcaption')?.before(panel)}
new MutationObserver(decorate).observe(document.body,{childList:true,subtree:true});decorate();
