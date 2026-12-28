// Extra question bank for the USABO Biology course (v2 upgrade).
// Adds new question types (true/false, select-all, ordering, calculation) to
// lessons and replaces low-quality auto-generated questions. Original to Meadow.
export const LESSON_EXTRAS = {
  /* ============================ U1 Cell Biology ============================ */
  'cell-theory-prokaryotes-eukaryotes': [
    {
      id: 'cell-theory-prokaryotes-eukaryotes#x1', t: 'tf',
      text: 'Bacterial ribosomes are 70S, while eukaryotic cytoplasmic ribosomes are 80S.',
      a: 0,
      ex: 'Prokaryotic ribosomes are 70S (50S + 30S), whereas eukaryotic cytoplasmic ribosomes are 80S (60S + 40S). Many antibiotics exploit this difference.',
    },
  ],
  'plasma-membrane-structure-transport': [
    {
      id: 'plasma-membrane-structure-transport#x1', t: 'multi',
      prompt: 'Select all statements that describe primary active transport.',
      options: ['It uses ATP directly as an energy source', 'It can move solutes against their concentration gradient', 'It depends on a pre-existing ion gradient rather than ATP', 'The Na⁺/K⁺-ATPase is an example'],
      answers: [0, 1, 3],
      ex: 'Primary active transport couples solute movement directly to ATP hydrolysis and can work against a gradient. Secondary active transport relies on a gradient set up by primary transport instead.',
    },
  ],

  /* ============================ U2 Molecular Biology ============================ */
  'dna-structure-replication': [
    {
      id: 'dna-structure-replication#x1', t: 'order',
      prompt: 'Put the events at a replication fork in the order they occur.',
      items: ['Helicase unwinds the double helix', 'Single-strand binding proteins stabilise the exposed strands', 'Primase synthesises an RNA primer', 'DNA polymerase extends the new strand 5′ to 3′', 'DNA ligase seals nicks in the sugar-phosphate backbone'],
      ex: 'Unwinding comes first, then the strands are held open, an RNA primer provides a free 3′-OH, DNA polymerase extends from it, and ligase joins the fragments on the lagging strand.',
    },
  ],
  'translation-genetic-code': [
    {
      id: 'translation-genetic-code#x1', t: 'tf',
      text: 'Wobble base pairing lets one tRNA read more than one codon, but only codons that share the same first two bases.',
      a: 0,
      ex: 'Wobble occurs at the third codon position (the 5′ base of the anticodon), so a single tRNA can recognise several codons that differ only in the third base.',
    },
  ],

  /* ============================ U3 Biochemistry ============================ */
  'enzyme-kinetics-regulation': [
    {
      id: 'enzyme-kinetics-regulation#x1', t: 'num',
      prompt: 'An enzyme has Vmax = 120 μmol/min and Km = 20 μM. Using the Michaelis–Menten equation, what is the initial velocity v (μmol/min) at [S] = 60 μM?',
      answer: 90, tol: 0.5, unit: 'μmol/min',
      hint: 'v = Vmax × [S] / (Km + [S])',
      ex: 'v = 120 × 60 / (20 + 60) = 7200 / 80 = 90 μmol/min.',
    },
  ],
  'bioenergetics-central-metabolism': [
    {
      id: 'bioenergetics-central-metabolism#x1', t: 'order',
      prompt: 'Put the stages of aerobic respiration in the order they occur.',
      items: ['Glycolysis', 'Pyruvate oxidation (link reaction)', 'Citric acid cycle', 'Oxidative phosphorylation'],
      ex: 'Glycolysis splits glucose in the cytosol, pyruvate oxidation and the citric acid cycle finish oxidising carbon in the matrix, and oxidative phosphorylation makes most of the ATP on the inner membrane.',
    },
  ],

  /* ============================ U4 Anatomy: Support & Control ============================ */
  'human-skeletal-system': [
    {
      id: 'human-skeletal-system#x1', t: 'tf',
      text: 'The epiphyseal plate is a band of hyaline cartilage that allows longitudinal bone growth during childhood.',
      a: 0,
      ex: 'Cartilage in the epiphyseal plate proliferates on the epiphyseal side and is replaced by bone on the diaphyseal side, lengthening the bone until the plate closes after puberty.',
    },
  ],
  'human-muscular-system': [
    {
      id: 'human-muscular-system#x1', t: 'multi',
      prompt: 'Select all features of cardiac muscle.',
      options: ['Striated fibres', 'Involuntary control', 'Intercalated discs with gap junctions', 'Many nuclei at the periphery of each fibre'],
      answers: [0, 1, 2],
      ex: 'Cardiac muscle is striated and involuntary, and its branched cells are joined by intercalated discs. Unlike skeletal fibres, cardiac myocytes usually have one or two central nuclei.',
    },
  ],

  /* ============================ U5 Anatomy: Transport & Viscera ============================ */
  'human-circulatory-system': [
    {
      id: 'human-circulatory-system#x1', t: 'order',
      prompt: 'Put these structures in the order blood passes through them, starting at the right atrium.',
      items: ['Right atrium', 'Right ventricle', 'Pulmonary arteries', 'Pulmonary veins', 'Left atrium', 'Left ventricle', 'Aorta'],
      ex: 'Right atrium → right ventricle → pulmonary arteries → lungs → pulmonary veins → left atrium → left ventricle → aorta. The pulmonary arteries carry deoxygenated blood; the pulmonary veins carry oxygenated blood.',
    },
  ],
  'human-respiratory-system': [
    {
      id: 'human-respiratory-system#x1', t: 'multi',
      prompt: 'Select all changes that increase oxygen unloading from haemoglobin at active tissues.',
      options: ['Lower pH', 'Higher CO₂ partial pressure', 'Higher temperature', 'Higher pH'],
      answers: [0, 1, 2],
      ex: 'The Bohr effect and related changes shift the oxygen dissociation curve to the right: lower pH, higher PCO₂ and higher temperature all reduce haemoglobin’s affinity for O₂. Higher pH shifts the curve left and increases affinity.',
    },
  ],

  /* ============================ U6 Anatomy: Excretion & Reproduction ============================ */
  'human-excretory-system': [
    {
      id: 'human-excretory-system#x1', t: 'order',
      prompt: 'Put the structures in the order filtrate or urine passes through them, from the glomerulus to the renal pelvis.',
      items: ['Glomerulus', 'Bowman’s capsule', 'Proximal convoluted tubule', 'Loop of Henle', 'Distal convoluted tubule', 'Collecting duct', 'Renal pelvis'],
      ex: 'Filtration happens at the glomerulus into Bowman’s capsule, then the filtrate passes through the proximal tubule, loop of Henle, distal tubule and collecting duct before draining into the renal pelvis.',
    },
  ],
  'human-reproductive-system': [
    {
      id: 'human-reproductive-system#x1', t: 'tf',
      text: 'Oogenesis produces four mature ova from each primary oocyte.',
      a: 1,
      ex: 'Meiosis in oogenesis is unequal: one primary oocyte yields one large secondary oocyte and a small first polar body, and finally one mature ovum plus polar bodies that degenerate.',
    },
  ],

  /* ============================ U7 Vertebrate Anatomy ============================ */
  'fish-amphibian-anatomy': [
    {
      id: 'fish-amphibian-anatomy#x1', t: 'multi',
      prompt: 'Select all features typical of adult amphibians.',
      options: ['Most have a three-chambered heart', 'They are ectothermic', 'Their skin is moist and permeable and assists gas exchange', 'Their eggs have a tough leathery shell adapted to dry land'],
      answers: [0, 1, 2],
      ex: 'Adult amphibians are ectotherms with a three-chambered heart (two atria, one ventricle) and moist skin used for cutaneous gas exchange. Their eggs are anamniotic — jelly-coated and laid in water or damp places, without a shell.',
    },
  ],
  'reptile-bird-anatomy': [
    {
      id: 'reptile-bird-anatomy#x1', t: 'tf',
      text: 'Birds have a four-chambered heart with completely separate pulmonary and systemic circuits.',
      a: 0,
      ex: 'The avian heart has two atria and two ventricles with no mixing of oxygenated and deoxygenated blood, which supports the high metabolic rate needed for flight.',
    },
  ],

  /* ============================ U8 Invertebrate Body Plans ============================ */
  'invertebrate-body-plans-1': [
    {
      id: 'invertebrate-body-plans-1#x1', t: 'multi',
      prompt: 'Select all features of arthropods.',
      options: ['Jointed appendages', 'Exoskeleton made of chitin', 'Closed circulatory system with a dorsal heart', 'Segmented body plan'],
      answers: [0, 1, 3],
      ex: 'Arthropods have a segmented body, jointed appendages and a chitinous exoskeleton that must be moulted to grow. They have an open circulatory system: haemolymph bathes the organs rather than staying inside vessels.',
    },
  ],
  'invertebrate-body-plans-2': [
    {
      id: 'invertebrate-body-plans-2#x1', t: 'order',
      prompt: 'Put the stages of complete metamorphosis (holometabolous development) in order, starting with the egg.',
      items: ['Egg', 'Larva', 'Pupa', 'Adult'],
      ex: 'Complete metamorphosis has four stages: egg → larva → pupa → adult. The larva and adult usually differ greatly in form and diet, which reduces competition between them.',
    },
  ],

  /* ============================ U9 Core Physiology ============================ */
  'nervous-system-physiology': [
    {
      id: 'nervous-system-physiology#x1', t: 'order',
      prompt: 'Put the phases of a neuronal action potential in the order they occur.',
      items: ['Resting membrane potential', 'Depolarisation by Na⁺ influx', 'Repolarisation by K⁺ efflux', 'Hyperpolarisation (after-hyperpolarisation)', 'Return to resting potential'],
      ex: 'Na⁺ channels open first and Na⁺ rushes in (depolarisation); they inactivate while K⁺ channels open and K⁺ leaves (repolarisation); slow K⁺ closure briefly over-shoots the resting potential before the pump restores the resting state.',
    },
  ],
  'immune-physiology': [
    {
      id: 'immune-physiology#x1', t: 'multi',
      prompt: 'Select all true statements about cytotoxic T cells (CD8⁺).',
      options: ['They kill infected or abnormal host cells', 'They recognise antigen presented on MHC class I', 'They release perforin and granzymes', 'They secrete antibodies'],
      answers: [0, 1, 2],
      ex: 'Cytotoxic T cells recognise endogenous antigen on MHC class I and kill the target cell with perforin and granzymes. Antibodies are made by plasma cells, which are differentiated B cells.',
    },
  ],

  /* ============================ U10 Comparative Physiology ============================ */
  'comparative-thermoregulation': [
    {
      id: 'comparative-thermoregulation#x1', t: 'multi',
      prompt: 'Select all mechanisms that increase heat loss from the body.',
      options: ['Sweating', 'Vasodilation of skin arterioles', 'Panting', 'Piloerection'],
      answers: [0, 1, 2],
      ex: 'Sweating and panting lose heat by evaporation, and vasodilation brings warm blood to the skin surface. Piloerection traps a layer of air and reduces heat loss, so it is used to keep warm.',
    },
  ],
  'comparative-respiration-circulation': [
    {
      id: 'comparative-respiration-circulation#x1', t: 'tf',
      text: 'Countercurrent exchange in fish gills allows oxygen extraction from water to exceed 80%.',
      a: 0,
      ex: 'Because water and blood flow in opposite directions over the lamellae, a favourable partial-pressure gradient is maintained along the whole exchange surface, so fish can extract over 80% of dissolved oxygen.',
    },
  ],

  /* ============================ U11 Foundations of Classification ============================ */
  'classification-principles-nomenclature': [
    {
      id: 'classification-principles-nomenclature#x1', t: 'order',
      prompt: 'Put the Linnaean ranks in order from most inclusive to least inclusive.',
      items: ['Domain', 'Kingdom', 'Phylum', 'Class', 'Order', 'Family', 'Genus', 'Species'],
      ex: 'The standard hierarchy runs Domain → Kingdom → Phylum → Class → Order → Family → Genus → Species. Each rank contains fewer organisms than the one above it.',
    },
  ],
  'species-concepts': [
    {
      id: 'species-concepts#x1', t: 'tf',
      text: 'The biological species concept defines a species as populations that actually or potentially interbreed in nature and are reproductively isolated from other such groups.',
      a: 0,
      ex: 'This is Ernst Mayr’s biological species concept. It works well for sexually reproducing organisms but is hard to apply to asexual species and fossils.',
    },
  ],

  /* ============================ U12 Phylogenetics & Systematics ============================ */
  'phylogenetic-trees-cladistics': [
    {
      id: 'phylogenetic-trees-cladistics#x1', t: 'multi',
      prompt: 'Select all features of a clade (monophyletic group).',
      options: ['It includes a common ancestor', 'It includes all descendants of that ancestor', 'It may leave out some descendants if they look very different', 'It can be diagnosed by shared derived characters (synapomorphies)'],
      answers: [0, 1, 3],
      ex: 'A clade is a common ancestor plus all of its descendants. Shared derived characters support clades; leaving out descendants of the ancestor would make the group paraphyletic, not a clade.',
    },
  ],
  'molecular-systematics': [
    {
      id: 'molecular-systematics#x1', t: 'tf',
      text: 'Orthologs are genes in different species that diverged by speciation, while paralogs arose by gene duplication.',
      a: 0,
      ex: 'Orthologs trace back to a single ancestral gene that was separated when a species split. Paralogs are copies produced by duplication within a genome, and they can evolve new functions.',
    },
  ],

  /* ============================ U13 Domains, Kingdoms & Key Taxa ============================ */
  'domains-kingdoms': [
    {
      id: 'domains-kingdoms#x1', t: 'multi',
      prompt: 'Select all true statements about the three domains of life.',
      options: ['Bacteria and Archaea are prokaryotic', 'Archaea have histone-like proteins and ether-linked membrane lipids', 'Bacteria have peptidoglycan in their cell walls', 'Eukaryotes are more closely related to Bacteria than to Archaea'],
      answers: [0, 1, 2],
      ex: 'Bacteria and Archaea are prokaryotic but differ in cell-wall chemistry and membrane lipids. Molecular evidence places eukaryotes closer to Archaea (the Asgard archaea) than to Bacteria.',
    },
  ],
  'taxonomic-keys-identification': [
    {
      id: 'taxonomic-keys-identification#x1', t: 'tf',
      text: 'Each couplet of a dichotomous key offers two mutually exclusive choices.',
      a: 0,
      ex: 'A dichotomous key works by a series of paired, opposing statements (a couplet). Choosing the statement that matches the specimen leads to the next couplet or to the taxon name.',
    },
  ],

  /* ============================ U14 Water & Nutrient Transport ============================ */
  'water-transport-transpiration': [
    {
      id: 'water-transport-transpiration#x1', t: 'order',
      prompt: 'Put the structures in the path of water from the soil to the air.',
      items: ['Soil', 'Root hair', 'Root cortex', 'Xylem vessels', 'Leaf mesophyll', 'Stomatal pore', 'Atmosphere'],
      ex: 'Water enters a root hair by osmosis, crosses the cortex to reach the xylem, travels up the stem in xylem vessels, exits into leaf mesophyll cells and evaporates through stomatal pores.',
    },
  ],
  'phloem-transport-translocation': [
    {
      id: 'phloem-transport-translocation#x1', t: 'tf',
      text: 'According to the pressure-flow hypothesis, phloem sap moves from sources where sugar is loaded to sinks where sugar is unloaded or used.',
      a: 0,
      ex: 'Sucrose loaded into phloem at a source draws water in by osmosis, raising pressure. At a sink, sucrose is unloaded and water leaves, lowering pressure. Sap moves by bulk flow from high to low pressure.',
    },
  ],

  /* ============================ U15 Photosynthesis ============================ */
  'light-reactions-photophosphorylation': [
    {
      id: 'light-reactions-photophosphorylation#x1', t: 'order',
      prompt: 'Put these events of the light reactions in the order they occur.',
      items: ['Light excites electrons in photosystem II', 'Water is split, releasing O₂ and replacing electrons', 'Electrons pass down the chain and H⁺ is pumped into the thylakoid lumen', 'Photosystem I uses light to reduce NADP⁺ to NADPH', 'H⁺ flows back through ATP synthase to make ATP'],
      ex: 'This follows the Z-scheme: PSII is excited and water supplies replacement electrons, the electron transport chain pumps protons, PSI produces NADPH, and the proton gradient drives ATP synthesis.',
    },
  ],
  'calvin-cycle-photorespiration-c4-cam': [
    {
      id: 'calvin-cycle-photorespiration-c4-cam#x1', t: 'multi',
      prompt: 'Select all true statements about C4 and CAM plants.',
      options: ['C4 plants fix CO₂ into oxaloacetate in mesophyll cells', 'CAM plants fix CO₂ at night and store it as malic acid', 'Both reduce photorespiration by concentrating CO₂ around rubisco', 'C4 plants open their stomata mainly at night'],
      answers: [0, 1, 2],
      ex: 'C4 plants separate carbon fixation (mesophyll) from the Calvin cycle (bundle-sheath cells), while CAM plants separate them in time, opening stomata at night. Both raise CO₂ at rubisco and cut photorespiration. It is CAM plants, not C4 plants, that open stomata at night.',
    },
  ],

  /* ============================ U16 Growth Regulation & Development ============================ */
  'plant-hormones': [
    {
      id: 'plant-hormones#x1', t: 'multi',
      prompt: 'Select all true statements about auxin.',
      options: ['It promotes cell elongation', 'It moves by polar transport from shoot tips downward', 'High concentrations can inhibit growth and are used as herbicide', 'It promotes seed dormancy and closes stomata'],
      answers: [0, 1, 2],
      ex: 'Auxin (IAA) drives cell elongation and moves polarly away from the shoot apex. At high concentrations it triggers ethylene production and uncontrolled growth, which is why synthetic auxins work as herbicides. Dormancy and stomatal closure are mainly abscisic acid jobs.',
    },
  ],
  'photoperiodism-vernalization-flowering': [
    {
      id: 'photoperiodism-vernalization-flowering#x1', t: 'tf',
      text: 'Short-day plants flower when the night is longer than a critical dark period.',
      a: 0,
      ex: 'Short-day plants are really long-night plants: they flower only when uninterrupted darkness exceeds a critical length. A flash of light during the night can prevent flowering.',
    },
  ],

  /* ============================ U17 Whole-Plant & Stress Physiology ============================ */
  'plant-stress-physiology-defense': [
    {
      id: 'plant-stress-physiology-defense#x1', t: 'multi',
      prompt: 'Select all defences plants use against herbivores.',
      options: ['Thorns and spines', 'Tannins and alkaloids', 'Jasmonate signalling that induces protease inhibitors', 'Abscisic acid closing stomata during drought'],
      answers: [0, 1, 2],
      ex: 'Mechanical defences (thorns, spines), chemical toxins (tannins, alkaloids) and induced defences such as jasmonate-driven protease inhibitors all deter herbivores. Stomatal closure by ABA is a drought response, not a herbivore defence.',
    },
    {
      id: 'plant-stress-physiology-defense#x2', t: 'tf',
      text: 'Some salt-tolerant plants accumulate compatible solutes such as proline or glycine betaine to maintain osmotic balance under salt stress.',
      a: 0,
      ex: 'Compatible solutes raise internal osmolarity without interfering with enzymes and membranes, letting the plant keep taking up water in saline or dry soils. Ion pumps that exclude Na⁺ and sequester it in vacuoles work alongside them.',
    },
  ],

  /* ============================ U18 Tissue Foundations ============================ */
  'plant-tissue-systems': [
    {
      id: 'plant-tissue-systems#x1', t: 'multi',
      prompt: 'Select all plant tissues that are simple tissues, made of one cell type.',
      options: ['Parenchyma', 'Collenchyma', 'Sclerenchyma', 'Xylem'],
      answers: [0, 1, 2],
      ex: 'Parenchyma, collenchyma and sclerenchyma are each made of one main cell type, so they are simple tissues. Xylem is a complex tissue: it contains vessels, tracheids, fibres and living parenchyma cells.',
    },
  ],
  'xylem-phloem-vascular-tissue': [
    {
      id: 'xylem-phloem-vascular-tissue#x1', t: 'tf',
      text: 'Tracheids are dead at maturity and conduct water, whereas sieve-tube elements are living at maturity and conduct sugars.',
      a: 0,
      ex: 'Tracheids and vessel elements are dead, hollow cells with lignified walls that carry water under negative pressure. Sieve-tube elements remain alive but lose their nucleus and most organelles so sugars can flow through their sieve plates.',
    },
  ],

  /* ============================ U19 Vegetative Organs ============================ */
  'root-anatomy': [
    {
      id: 'root-anatomy#x1', t: 'order',
      prompt: 'Put the zones of a growing root in order from the root tip upward.',
      items: ['Root cap', 'Zone of cell division (meristem)', 'Zone of elongation', 'Zone of maturation (differentiation)'],
      ex: 'The root cap protects the tip and senses gravity. Behind it, cells divide in the apical meristem, elongate in the elongation zone and differentiate into tissues (with root hairs forming) in the maturation zone.',
    },
  ],
  'leaf-anatomy': [
    {
      id: 'leaf-anatomy#x1', t: 'multi',
      prompt: 'Select all features of the leaf epidermis that reduce water loss.',
      options: ['A waxy cuticle', 'Stomata that can close', 'Guard cells that regulate the stomatal pore', 'Large air spaces in the spongy mesophyll'],
      answers: [0, 1, 2],
      ex: 'The cuticle is a waterproof barrier, and guard cells close stomata when water is scarce. Spongy mesophyll air spaces increase the internal surface area for gas exchange; they do not reduce water loss directly.',
    },
  ],

  /* ============================ U20 Secondary Growth ============================ */
  'secondary-growth-wood-anatomy': [
    {
      id: 'secondary-growth-wood-anatomy#x1', t: 'order',
      prompt: 'Put these stem tissues in order from the outside inward.',
      items: ['Cork (phellem)', 'Cork cambium (phellogen)', 'Phelloderm', 'Secondary phloem', 'Vascular cambium', 'Secondary xylem (wood)'],
      ex: 'The periderm is cork, cork cambium and phelloderm, produced toward the outside of the stem. Beneath it lie secondary phloem, the vascular cambium, and secondary xylem (wood) toward the centre.',
    },
  ],
  'monocot-dicot-comparative-anatomy': [
    {
      id: 'monocot-dicot-comparative-anatomy#x1', t: 'multi',
      prompt: 'Select all features typical of monocots.',
      options: ['Vascular bundles scattered in the stem', 'Floral parts usually in multiples of three', 'Leaves with parallel venation', 'A taproot system'],
      answers: [0, 1, 2],
      ex: 'Monocots have scattered vascular bundles, trimerous flowers and parallel-veined leaves, and their roots are usually fibrous. A taproot system with a persistent main root is typical of most dicots.',
    },
  ],

  /* ============================ U21 Reproductive Structures ============================ */
  'flower-anatomy-reproductive-structures': [
    {
      id: 'flower-anatomy-reproductive-structures#x1', t: 'order',
      prompt: 'Put the parts of a flower in order from the outermost whorl to the innermost.',
      items: ['Sepals (calyx)', 'Petals (corolla)', 'Stamens (androecium)', 'Carpels (gynoecium)'],
      ex: 'From outside in: calyx (sepals), corolla (petals), male androecium (stamens) and female gynoecium (carpels). Each whorl sits on the receptacle.',
    },
  ],
  'seed-fruit-anatomy': [
    {
      id: 'seed-fruit-anatomy#x1', t: 'tf',
      text: 'A true fruit develops from the ovary wall (pericarp), while a strawberry is an aggregate fruit formed from many separate ovaries of one flower.',
      a: 0,
      ex: 'A simple true fruit such as a peach comes from one ovary. A strawberry is an aggregate of many tiny achenes, each from a separate carpel of the same flower, sitting on a swollen fleshy receptacle.',
    },
  ],

  /* ============================ U22 Transmission Genetics ============================ */
  'mendelian-inheritance-probability': [
    {
      id: 'mendelian-inheritance-probability#x1', t: 'num',
      prompt: 'In a monohybrid cross Aa × Aa, what is the probability, in percent, that an offspring is homozygous recessive (aa)?',
      answer: 25, tol: 0.1, unit: '%',
      hint: 'Draw a 2 × 2 Punnett square for Aa × Aa.',
      ex: 'Aa × Aa gives 1 AA : 2 Aa : 1 aa, so 1/4 = 25% of offspring are aa.',
    },
  ],
  'extensions-of-mendelian-inheritance': [
    {
      id: 'extensions-of-mendelian-inheritance#x1', t: 'multi',
      prompt: 'Select all inheritance patterns that classically give a 1:2:1 phenotypic ratio in the F2 of a monohybrid cross.',
      options: ['Incomplete dominance', 'Codominance', 'Complete dominance', 'X-linked recessive'],
      answers: [0, 1],
      ex: 'With incomplete dominance or codominance, heterozygotes have their own phenotype, so the F2 phenotypes are 1:2:1. Complete dominance hides the heterozygote and gives 3:1 instead.',
    },
  ],

  /* ============================ U23 Chromosomal Genetics ============================ */
  'linkage-recombination-genetic-mapping': [
    {
      id: 'linkage-recombination-genetic-mapping#x1', t: 'num',
      prompt: 'Two genes are 12 map units apart on the same chromosome. In a testcross, what percentage of offspring are expected to be recombinant?',
      answer: 12, tol: 0.5, unit: '%',
      hint: 'One map unit equals a 1% recombination frequency.',
      ex: 'Recombination frequency equals the map distance in centimorgans for short distances, so 12 map units means about 12% recombinant offspring.',
    },
  ],
  'chromosomal-variation-number-structure': [
    {
      id: 'chromosomal-variation-number-structure#x1', t: 'tf',
      text: 'A Robertsonian translocation joins two acrocentric chromosomes at their centromeres and reduces the chromosome number by one.',
      a: 0,
      ex: 'In a Robertsonian translocation the long arms of two acrocentric chromosomes fuse into one metacentric chromosome. The carrier has 45 chromosomes instead of 46 but usually remains phenotypically normal, though gametes may be unbalanced.',
    },
  ],

  /* ============================ U24 Beyond Mendel ============================ */
  'extranuclear-non-mendelian-inheritance': [
    {
      id: 'extranuclear-non-mendelian-inheritance#x1', t: 'tf',
      text: 'In humans, mitochondrial DNA is inherited almost exclusively from the mother.',
      a: 0,
      ex: 'The egg contributes virtually all the cytoplasm, including mitochondria, to the zygote. Paternal mitochondria that enter the egg are usually targeted for destruction, so mitochondrial diseases show maternal inheritance.',
    },
  ],
  'quantitative-genetics-heritability-inbreeding': [
    {
      id: 'quantitative-genetics-heritability-inbreeding#x1', t: 'multi',
      prompt: 'Select all true statements about narrow-sense heritability (h²).',
      options: ['It is the proportion of phenotypic variance due to additive genetic variance', 'It applies to a specific population in a specific environment', 'It can be estimated from the slope of offspring mean on mid-parent value', 'A value of 1 means all variation is environmental'],
      answers: [0, 1, 2],
      ex: 'Narrow-sense heritability is VA/VP and predicts how a population responds to selection. It is not a fixed property of a trait, and h² = 1 would mean none of the variation is environmental.',
    },
  ],

  /* ============================ U25 Ecology Foundations & Populations ============================ */
  'eco-population': [
    {
      id: 'eco-population#x1', t: 'multi',
      prompt: 'Select all assumptions of the exponential growth model dN/dt = rN.',
      options: ['A constant per capita growth rate r', 'Unlimited resources', 'No immigration or emigration', 'Density dependence slows growth as N rises'],
      answers: [0, 1, 2],
      ex: 'The exponential model describes a closed population with constant r and unlimited resources, so growth accelerates without limit. Density dependence belongs to the logistic model.',
    },
    {
      id: 'eco-population#x2', t: 'num',
      prompt: 'A bacterial population starts with N0 = 500 cells and grows exponentially with r = 0.35 h⁻¹. Using N(t) = N0 e^(rt), what is the population after 2 hours (nearest whole number)?',
      answer: 1007, tol: 2, unit: 'cells',
      hint: 'N(2) = 500 × e^(0.35 × 2)',
      ex: 'e^0.7 ≈ 2.0138, so N ≈ 500 × 2.0138 = 1,006.9 ≈ 1,007 cells.',
    },
    {
      id: 'eco-population#x3', t: 'cloze', sec: 'Logistic growth',
      text: 'In the logistic growth equation dN/dt = rN(1 − N/K), the symbol K is the ____.',
      options: ['carrying capacity', 'intrinsic rate of increase', 'doubling time', 'net reproductive rate'],
      a: 0,
      ex: 'K is the carrying capacity, the maximum population size the environment can sustain. As N approaches K, the term (1 − N/K) approaches zero and growth slows.',
    },
    {
      id: 'eco-population#x4', t: 'mcq', sec: 'r/K selection theory',
      prompt: 'Which life-history strategy is typical of an r-selected species?',
      options: ['Late maturity and few, well-cared-for offspring', 'Early maturity, many small offspring and little parental care', 'Long lifespan and a stable population near K', 'High competitive ability in a climax community'],
      a: 1,
      ex: 'r-selected species live in unstable environments and bet on numbers: early maturity, high fecundity, small offspring and little parental care. K-selected species invest in fewer, better-cared-for offspring and compete strongly near carrying capacity.',
    },
    {
      id: 'eco-population#x5', t: 'cloze', sec: 'Metapopulations',
      text: 'In metapopulation theory, a habitat corridor can raise the colonisation rate c and lower the local ____ rate e, increasing the fraction p of occupied patches.',
      options: ['extinction', 'birth', 'immigration', 'carrying'],
      a: 0,
      ex: 'A corridor lets individuals move between habitat fragments, so empty patches are recolonised more often (higher c) and small local populations die out less often (lower e). A higher p means more of the metapopulation persists.',
    },
  ],

  /* ============================ U26 Communities, Ecosystems & Biogeography ============================ */
  'eco-community': [
    {
      id: 'eco-community#x1', t: 'tf',
      text: 'The competitive exclusion principle predicts that two species competing for the same limiting resource cannot coexist indefinitely under constant conditions.',
      a: 0,
      ex: 'If two species need exactly the same limiting resource, the better competitor drives the other to local extinction — or the species evolve to use different resources (resource partitioning). Gause’s classic experiments with Paramecium demonstrated this.',
    },
  ],
  'eco-ecosystem': [
    {
      id: 'eco-ecosystem#x1', t: 'num',
      prompt: 'Primary producers capture 20,000 kJ of energy. Assuming 10% transfer efficiency at each step, how many kJ reach secondary consumers?',
      answer: 200, tol: 1, unit: 'kJ',
      hint: 'Secondary consumers are two transfers above the producers.',
      ex: 'Producers 20,000 kJ → primary consumers 2,000 kJ → secondary consumers 200 kJ. About 90% of energy is lost as heat and in waste at each transfer.',
    },
  ],
  'eco-biogeography': [
    {
      id: 'eco-biogeography#x1', t: 'tf',
      text: 'According to island biogeography theory, species richness tends to increase with island area and decrease with distance from the mainland.',
      a: 0,
      ex: 'Larger islands hold larger populations and more habitats, lowering extinction rates. Islands closer to the mainland receive more immigrants, raising colonisation rates. Both raise the equilibrium number of species.',
    },
  ],

  /* ============================ U27 Conservation & Global Change ============================ */
  'eco-conservation': [
    {
      id: 'eco-conservation#x1', t: 'multi',
      prompt: 'Select all factors that make a population more vulnerable to extinction.',
      options: ['Small population size', 'Low genetic diversity', 'Large area requirements and habitat fragmentation', 'Very high reproductive rate'],
      answers: [0, 1, 2],
      ex: 'Small size, low diversity and habitat loss make populations more likely to disappear through chance events, inbreeding and loss of range. High reproductive rate usually helps a population recover faster.',
    },
    {
      id: 'eco-conservation#x2', t: 'num',
      prompt: 'A population survey finds 80 males and 20 females. Using Ne = 4NmNf / (Nm + Nf), what is the effective population size Ne?',
      answer: 64, tol: 0,
      unit: '',
      hint: 'Multiply 4 × 80 × 20, then divide by 100.',
      ex: 'Ne = 4 × 80 × 20 / (80 + 20) = 6,400 / 100 = 64. An unequal sex ratio lowers Ne well below the census size of 100.',
    },
    {
      id: 'eco-conservation#x3', t: 'tf',
      text: 'A minimum viable population (MVP) is the smallest population size estimated to have a high chance of persisting for a given time.',
      a: 0,
      ex: 'MVP is estimated by population viability analysis (PVA), which models extinction risk from demography, genetics and environmental variation. It is a planning target, not a guarantee.',
    },
  ],
  'eco-global-change': [
    {
      id: 'eco-global-change#x1', t: 'tf',
      text: 'Ocean acidification is caused mainly by rising atmospheric CO₂ dissolving in seawater.',
      a: 0,
      ex: 'Dissolved CO₂ reacts with water to form carbonic acid, which releases H⁺ and lowers ocean pH. This makes carbonate ions scarcer and makes it harder for corals, shellfish and other calcifiers to build shells and skeletons.',
    },
  ],

  /* ============================ U28 Foundations of Behavior ============================ */
  'mechanisms-of-behavior': [
    {
      id: 'mechanisms-of-behavior#x1', t: 'tf',
      text: 'A fixed action pattern is an innate, stereotyped behaviour that, once triggered by a sign stimulus, usually runs to completion.',
      a: 0,
      ex: 'A fixed action pattern is hard-wired and triggered by a specific sign stimulus (releaser). Once started it typically continues to the end even if the stimulus is removed, as in the three-spined stickleback’s response to a red belly.',
    },
  ],
  'development-learning': [
    {
      id: 'development-learning#x1', t: 'multi',
      prompt: 'Select all examples of learning.',
      options: ['Habituation to a repeated harmless stimulus', 'Classical conditioning', 'Trial-and-error association', 'A reflex withdrawal from a hot object'],
      answers: [0, 1, 2],
      ex: 'Learning is a relatively lasting change in behaviour based on experience: habituation, classical conditioning and trial-and-error all qualify. A withdrawal reflex is an innate, unlearned response.',
    },
  ],

  /* ============================ U29 Communication & Orientation ============================ */
  'animal-communication': [
    {
      id: 'animal-communication#x1', t: 'multi',
      prompt: 'Select all true statements about the honeybee waggle dance.',
      options: ['It communicates the direction and distance of a food source', 'The angle of the waggle run from vertical encodes direction relative to the sun', 'The duration of the waggle run encodes distance', 'It is purely a tactile signal used only inside the dark hive'],
      answers: [0, 1, 2],
      ex: 'The waggle dance encodes direction (the angle relative to vertical maps onto the angle from the sun) and distance (longer waggle runs mean farther food). It is a multimodal signal: dancing bees also sense vibrations, airflow and touch in the dark hive.',
    },
  ],
  'orientation-navigation': [
    {
      id: 'orientation-navigation#x1', t: 'tf',
      text: 'Monarch butterflies use a time-compensated sun compass, which relies on an internal circadian clock.',
      a: 0,
      ex: 'Because the sun moves across the sky during the day, monarchs combine the sun’s position with their circadian clock to keep a constant flight direction. Clock-shifting experiments make them fly in a predictably wrong direction.',
    },
  ],

  /* ============================ U30 Behavioral Ecology ============================ */
  'foraging-anti-predator-behavior': [
    {
      id: 'foraging-anti-predator-behavior#x1', t: 'multi',
      prompt: 'Select all predictions of optimal foraging theory.',
      options: ['Animals maximise net energy gained per unit of time', 'Animals balance energy gained against time and risk costs', 'Animals always choose the largest prey regardless of handling time', 'Animals should leave a patch when its marginal return falls below the average rate for the habitat'],
      answers: [0, 1, 3],
      ex: 'Optimal foraging theory treats foraging as an economic trade-off: energy gained, time spent and risk taken. Large prey may be skipped if handling time is too high, and the marginal value theorem predicts when to leave a patch.',
    },
  ],
  'kin-selection-altruism-eusociality': [
    {
      id: 'kin-selection-altruism-eusociality#x1', t: 'num',
      prompt: 'Hamilton’s rule says altruism spreads when rB > C. If the benefit to the recipient is B = 8 and the cost to the actor is C = 2, what is the threshold coefficient of relatedness r required?',
      answer: 0.25, tol: 0.01, unit: '',
      hint: 'Set rB = C and solve for r.',
      ex: 'r > C / B = 2 / 8 = 0.25. For example, full siblings have r = 0.5, so helping a sibling with B = 8 at cost C = 2 satisfies Hamilton’s rule.',
    },
  ],

  /* ============================ U31 Social Structure & Rhythms ============================ */
  'aggression-territoriality-social-structure': [
    {
      id: 'aggression-territoriality-social-structure#x1', t: 'tf',
      text: 'In a dominance hierarchy, subordinates usually have better access to resources and lower stress than dominants.',
      a: 1,
      ex: 'Dominants get priority access to food, mates and shelter. Subordinates often show higher chronic stress hormones and lower reproductive success, although dominants may pay a cost in energy and injury.',
    },
  ],
  'biological-rhythms': [
    {
      id: 'biological-rhythms#x1', t: 'multi',
      prompt: 'Select all true statements about circadian rhythms.',
      options: ['They are approximately 24-hour cycles', 'In mammals, the master clock is in the suprachiasmatic nucleus (SCN)', 'They persist in constant conditions with a free-running period near 24 hours', 'They are driven only by external light and stop completely without it'],
      answers: [0, 1, 2],
      ex: 'Circadian rhythms are self-sustained endogenous clocks with a free-running period close to 24 hours; in mammals the SCN acts as the master pacemaker. Light entrains (resets) the clock but does not generate the rhythm on its own.',
    },
  ],

  /* ============================ U32 Bioinformatics: Databases, Alignment & Trees ============================ */
  'bioinfo-databases': [
    {
      id: 'bioinfo-databases#x1', t: 'tf',
      text: 'GenBank and RefSeq are nucleotide sequence databases maintained by NCBI.',
      a: 0,
      ex: 'GenBank stores submitted sequences from researchers, while RefSeq provides a curated, non-redundant reference set of genomes, transcripts and proteins. Both are run by NCBI.',
    },
    {
      id: 'bioinfo-databases#x2', t: 'multi',
      prompt: 'Select all information you can find in a UniProt entry for a protein.',
      options: ['Amino acid sequence', 'Functional annotation and domains', 'Post-translational modification sites', 'The 3D atomic coordinates of the protein'],
      answers: [0, 1, 2],
      ex: 'UniProt stores protein sequences with annotation: function, domains, modifications and cross-references. Atomic 3D coordinates are stored in the Protein Data Bank (PDB), though UniProt links to them.',
    },
    {
      id: 'bioinfo-databases#x3', t: 'cloze',
      text: 'An ____ number is a stable identifier for a sequence record, such as NP_000509 for human beta-globin.',
      options: ['accession', 'ORF', 'codon', 'motif'],
      a: 0,
      ex: 'Accession numbers identify sequence records in databases like GenBank, RefSeq and UniProt. They stay the same even when the record is updated.',
    },
    {
      id: 'bioinfo-databases#x4', t: 'mcq',
      prompt: 'Which resource would you use to compute the theoretical isoelectric point (pI) and molecular weight of a protein sequence?',
      options: ['NCBI BLAST', 'ExPASy Compute pI/Mw', 'Protein Data Bank (PDB)', 'GenBank'],
      a: 1,
      ex: 'ExPASy’s Compute pI/Mw tool takes a protein sequence and predicts its isoelectric point and molecular weight from the amino acid composition. BLAST searches for similarity, GenBank stores nucleotide records and PDB stores structures.',
    },
    {
      id: 'bioinfo-databases#x5', t: 'order',
      prompt: 'Put the steps for downloading a protein sequence from UniProt in a sensible order.',
      items: ['Go to uniprot.org and search by protein name or accession', 'Open the best-matching reviewed (Swiss-Prot) entry', 'Choose Download or Export', 'Select FASTA format and copy the sequence'],
      ex: 'Searching first finds the right entry; reviewed Swiss-Prot entries are manually annotated and preferred; the download menu then gives the sequence in FASTA format for BLAST or alignment.',
    },
    {
      id: 'bioinfo-databases#x6', t: 'tf',
      text: 'TrEMBL is the unreviewed, automatically annotated section of UniProt.',
      a: 0,
      ex: 'Swiss-Prot is the manually reviewed part of UniProt, while TrEMBL holds translations of nucleotide sequences that are annotated automatically and have not yet been reviewed by a curator.',
    },
  ],
  'bioinfo-alignment': [
    {
      id: 'bioinfo-alignment#x1', t: 'tf',
      text: 'In the Needleman–Wunsch algorithm for a global alignment, traceback begins at the bottom-right cell of the dynamic programming matrix.',
      a: 0,
      ex: 'The Needleman–Wunsch matrix is filled from top-left to bottom-right, and the optimal global alignment is read back from the bottom-right cell. Smith–Waterman (local alignment) instead starts from the highest-scoring cell.',
    },
    {
      id: 'bioinfo-alignment#x2', t: 'multi',
      prompt: 'Select all true statements about BLAST.',
      options: ['It is a heuristic local alignment search', 'It finds short word matches (seeds) to pick candidate sequences quickly', 'It reports an E-value for each hit', 'It guarantees the mathematically optimal alignment'],
      answers: [0, 1, 2],
      ex: 'BLAST is fast because it looks for short exact or near-exact word matches before extending them, so it is heuristic rather than guaranteed optimal. Each hit is reported with an E-value.',
    },
    {
      id: 'bioinfo-alignment#x3', t: 'num',
      prompt: 'Using match = +1, mismatch = 0 and gap = −1, what is the score of aligning AGTAC with AGTAC with no gaps?',
      answer: 5, tol: 0, unit: 'points',
      hint: 'Count the matching positions.',
      ex: 'All 5 positions match, so the score is 5 × (+1) = 5.',
    },
    {
      id: 'bioinfo-alignment#x4', t: 'cloze',
      text: 'In a pairwise alignment, a ____ is introduced when a residue in one sequence has no counterpart in the other sequence.',
      options: ['gap', 'match', 'mismatch', 'codon'],
      a: 0,
      ex: 'Gaps represent insertions or deletions (indels) that happened after two sequences diverged. Gap penalties control how freely an alignment introduces them.',
    },
  ],
  'bioinfo-trees': [
    {
      id: 'bioinfo-trees#x1', t: 'tf',
      text: 'A bootstrap value of 95% at a node indicates strong support for that clade across resampled alignments.',
      a: 0,
      ex: 'Bootstrapping resamples alignment columns many times and rebuilds the tree. The bootstrap value is the percentage of replicates that recover the clade, so 95% means the clade appears in 95% of replicates — strong support.',
    },
    {
      id: 'bioinfo-trees#x2', t: 'mcq',
      prompt: 'Which distance-based tree method assumes a constant rate of evolution and clusters the most similar taxa first?',
      options: ['UPGMA', 'Maximum parsimony', 'Maximum likelihood', 'Bayesian inference'],
      a: 0,
      ex: 'UPGMA (Unweighted Pair Group Method with Arithmetic Mean) repeatedly joins the closest pair and averages distances. It assumes an equal rate of evolution (an ultrametric tree), so it can mislead when rates differ; neighbour-joining relaxes that assumption.',
    },
  ],
  'bioinfo-structure': [
    {
      id: 'bioinfo-structure#x1', t: 'tf',
      text: 'Hydrophobic residues tend to be buried in the interior of a folded globular protein, while polar and charged residues are more often on the surface.',
      a: 0,
      ex: 'Burying hydrophobic side chains away from water is a major driving force in protein folding (the hydrophobic effect). Polar and charged residues are happy at the surface, where they interact with water.',
    },
    {
      id: 'bioinfo-structure#x2', t: 'mcq',
      prompt: 'Which secondary structure element is a coiled structure stabilised by hydrogen bonds between residues i and i + 4 of the same chain?',
      options: ['Alpha helix', 'Beta sheet', 'Beta turn', 'Random coil'],
      a: 0,
      ex: 'In an alpha helix the backbone carbonyl oxygen of residue i hydrogen-bonds to the amide hydrogen of residue i + 4, giving a regular right-handed coil. Beta sheets are held together by hydrogen bonds between neighbouring strands.',
    },
    {
      id: 'bioinfo-structure#x3', t: 'num',
      prompt: 'A sliding window of 50 residues is moved along a protein of 250 residues in steps of 10 residues. How many windows are analysed?',
      answer: 21, tol: 0, unit: 'windows',
      hint: 'Number of windows = (length − window) / step + 1.',
      ex: '(250 − 50) / 10 + 1 = 20 + 1 = 21 windows.',
    },
    {
      id: 'bioinfo-structure#x4', t: 'mcq',
      prompt: 'Which interaction is the main driving force that buries hydrophobic side chains inside a folded globular protein?',
      options: ['The hydrophobic effect', 'Hydrogen bonds with water', 'Ionic bonds', 'Disulfide bonds'],
      a: 0,
      ex: 'Water molecules form ordered cages around non-polar side chains. Burying those side chains inside the protein releases the ordered water and increases entropy, which drives folding. Disulfide bonds can stabilise a fold but do not drive burial.',
    },
  ],
  'bioinfo-worked': [
    {
      id: 'bioinfo-worked#x1', t: 'mcq',
      prompt: 'Which tool would you use to find open reading frames in a newly sequenced DNA fragment?',
      options: ['NCBI ORFfinder', 'ExPASy Compute pI/Mw', 'Jnet', 'Clustal Omega'],
      a: 0,
      ex: 'ORFfinder scans a DNA sequence in all six reading frames and reports open reading frames. Compute pI/Mw works on proteins, Jnet predicts secondary structure and Clustal Omega aligns sequences.',
    },
    {
      id: 'bioinfo-worked#x2', t: 'tf',
      text: 'The standard genetic code (translation table 1) is the default code used by ORF finders for most nuclear genes.',
      a: 0,
      ex: 'Translation table 1 is the standard code for nuclear genes. Mitochondria and some ciliates use variant codes (for example, UGA can encode tryptophan in mitochondria).',
    },
    {
      id: 'bioinfo-worked#x3', t: 'order',
      prompt: 'Put the steps for homology modelling a protein in a sensible order.',
      items: ['Find a suitable template structure', 'Align the target sequence to the template', 'Build the 3D model', 'Evaluate the model with quality scores and a Ramachandran plot'],
      ex: 'Homology modelling needs a template first, then an accurate target–template alignment, then model building, and finally validation. A poor alignment dooms the model no matter how good the software is.',
    },
    {
      id: 'bioinfo-worked#x4', t: 'multi',
      prompt: 'Select all checks you should run to evaluate a homology model.',
      options: ['Ramachandran plot favoured regions', 'QMEAN or a similar quality score', 'Comparison of the model with the template’s known fold', 'Ignoring gaps in the alignment'],
      answers: [0, 1, 2],
      ex: 'A good model has most residues in favoured Ramachandran regions, a reasonable QMEAN score and a fold consistent with the template. Gaps and insertions are exactly where errors hide, so they must be checked, not ignored.',
    },
    {
      id: 'bioinfo-worked#x5', t: 'num',
      prompt: 'A 3,000 bp DNA sequence contains one uninterrupted open reading frame. How many amino acids long is the encoded protein, excluding the stop codon?',
      answer: 1000, tol: 0, unit: 'amino acids',
      hint: 'Each amino acid is encoded by three bases.',
      ex: '3,000 bp / 3 bp per codon = 1,000 codons, so the protein has 1,000 amino acids (the stop codon is excluded and does not encode an amino acid).',
    },
    {
      id: 'bioinfo-worked#x6', t: 'cloze',
      text: 'To search a protein sequence against a database of curated, manually annotated proteins, choose the ____ database in BLAST.',
      options: ['Swiss-Prot', 'GenBank', 'PDB', 'RefSeq'],
      a: 0,
      ex: 'Swiss-Prot is the manually annotated, reviewed section of UniProt. Searching it with blastp returns well-curated protein hits rather than automatic translations.',
    },
    {
      id: 'bioinfo-worked#x7', t: 'tf',
      text: 'An E-value threshold of 1e-5 is stricter than a threshold of 1e-2.',
      a: 0,
      ex: 'The E-value is the expected number of chance hits. Smaller is more stringent, so 1e-5 (0.00001) accepts fewer, stronger hits than 1e-2 (0.01).',
    },
    {
      id: 'bioinfo-worked#x8', t: 'mcq',
      prompt: 'Which database would you scan with hmmscan to identify conserved protein domains?',
      options: ['Pfam-A', 'GenBank', 'RefSeq', 'dbSNP'],
      a: 0,
      ex: 'Pfam-A is a collection of profile hidden Markov models (HMMs), one per protein domain family. hmmscan matches a query protein against those models to find domains.',
    },
  ],

  /* ============================ U34 Foundations & Evidence ============================ */
  'evidence-for-evolution': [
    {
      id: 'evidence-for-evolution#x1', t: 'multi',
      prompt: 'Select all observations that count as evidence for evolution.',
      options: ['Transitional fossils such as Tiktaalik', 'Vestigial structures such as the human coccyx', 'Homologous forelimb bones shared by mammals', 'Unrelated species in similar habitats looking alike'],
      answers: [0, 1, 2],
      ex: 'Transitional fossils, vestigial structures and homologous anatomy all point to common ancestry. Similar-looking unrelated species (convergent evolution) show adaptation to similar habitats, not shared ancestry.',
    },
  ],
  'history-of-life-origin-and-major-transitions': [
    {
      id: 'history-of-life-origin-and-major-transitions#x1', t: 'order',
      prompt: 'Put these events in the history of life in order from earliest to most recent.',
      items: ['Origin of the first cells', 'Great Oxidation Event', 'Cambrian explosion', 'Colonisation of land by plants'],
      ex: 'Life arose before 3.5 billion years ago, oxygen built up in the Great Oxidation Event about 2.4 billion years ago, the Cambrian explosion occurred about 541 million years ago, and plants colonised land around 470 million years ago.',
    },
  ],

  /* ============================ U35 Mechanisms of Change ============================ */
  'population-genetics-hardy-weinberg-equilibrium': [
    {
      id: 'population-genetics-hardy-weinberg-equilibrium#x1', t: 'num',
      prompt: 'In a population at Hardy–Weinberg equilibrium, the recessive allele frequency is q = 0.3. What percentage of individuals are heterozygous carriers (2pq)?',
      answer: 42, tol: 0.2, unit: '%',
      hint: 'p = 1 − q, then calculate 2pq.',
      ex: 'p = 1 − 0.3 = 0.7, so 2pq = 2 × 0.7 × 0.3 = 0.42 = 42%.',
    },
  ],
  'natural-selection-modes-and-fitness': [
    {
      id: 'natural-selection-modes-and-fitness#x1', t: 'multi',
      prompt: 'Select all true statements about modes of natural selection.',
      options: ['Directional selection shifts the mean phenotype', 'Stabilising selection reduces variance around the mean', 'Disruptive selection favours intermediate phenotypes', 'Balancing selection can maintain genetic variation'],
      answers: [0, 1, 3],
      ex: 'Directional selection moves the mean, stabilising selection narrows the distribution around the mean, and balancing selection (for example heterozygote advantage) keeps multiple alleles. Disruptive selection favours the extremes, not the intermediates.',
    },
  ],

  /* ============================ U36 Speciation & Macroevolution ============================ */
  'speciation-and-reproductive-isolation': [
    {
      id: 'speciation-and-reproductive-isolation#x1', t: 'multi',
      prompt: 'Select all prezygotic reproductive isolating mechanisms.',
      options: ['Habitat isolation', 'Temporal isolation', 'Behavioural isolation', 'Hybrid sterility'],
      answers: [0, 1, 2],
      ex: 'Prezygotic barriers prevent fertilisation: living in different habitats, breeding at different times or failing to recognise each other’s courtship. Hybrid sterility acts after a zygote forms, so it is postzygotic.',
    },
  ],
  'macroevolutionary-patterns-and-mass-extinctions': [
    {
      id: 'macroevolutionary-patterns-and-mass-extinctions#x1', t: 'tf',
      text: 'The end-Permian mass extinction was the largest in Earth’s history, eliminating roughly 90% of marine species.',
      a: 0,
      ex: 'The end-Permian extinction about 252 million years ago wiped out an estimated 81–96% of marine species and most land vertebrates. It marks the boundary between the Paleozoic and Mesozoic eras.',
    },
  ],

  /* ============================ U37 Applied & Synthesis ============================ */
  'coevolution-and-species-interactions': [
    {
      id: 'coevolution-and-species-interactions#x1', t: 'tf',
      text: 'In a mutualism, both interacting species benefit (+/+).',
      a: 0,
      ex: 'Mutualism is a +/+ interaction: both partners gain fitness, as in mycorrhizal fungi supplying nutrients to plant roots in exchange for sugars. Compare competition (−/−), predation (+/−) and commensalism (+/0).',
    },
  ],
  'human-evolution-and-hominid-phylogeny': [
    {
      id: 'human-evolution-and-hominid-phylogeny#x1', t: 'order',
      prompt: 'Put these hominids in order from oldest to most recent first appearance in the fossil record.',
      items: ['Australopithecus afarensis', 'Homo habilis', 'Homo erectus', 'Homo neanderthalensis', 'Homo sapiens'],
      ex: 'Australopithecus afarensis (about 3.9–2.9 million years ago) is followed by Homo habilis (about 2.4–1.4 million years ago), Homo erectus (about 1.9 million–110,000 years ago), Homo neanderthalensis (about 400,000–40,000 years ago) and Homo sapiens (about 300,000 years ago to today).',
    },
  ],

  /* ============================ U38 Biostatistics ============================ */
  'biostat-inferential': [
    {
      id: 'biostat-inferential#x1', t: 'num',
      prompt: 'For a chi-square test on a 2 × 2 contingency table, how many degrees of freedom are there?',
      answer: 1, tol: 0, unit: '',
      hint: 'df = (rows − 1) × (columns − 1).',
      ex: 'df = (2 − 1) × (2 − 1) = 1. For a goodness-of-fit test with k categories, df = k − 1 instead.',
    },
  ],
  'biostat-calculations': [
    {
      id: 'biostat-calculations#x1', t: 'num',
      prompt: 'You dilute 5 mL of a 2.0 M stock solution to a final volume of 50 mL. What is the final concentration in M?',
      answer: 0.2, tol: 0.005, unit: 'M',
      hint: 'C1V1 = C2V2',
      ex: 'C1V1 = C2V2, so 2.0 M × 5 mL = C2 × 50 mL and C2 = 10 / 50 = 0.2 M.',
    },
    {
      id: 'biostat-calculations#x2', t: 'tf',
      text: 'A statistically significant correlation proves that one variable causes the other.',
      a: 1,
      ex: 'Correlation measures the strength of a linear association and says nothing by itself about cause and effect. A lurking third variable or reverse causation can explain the link.',
    },
  ],
};
