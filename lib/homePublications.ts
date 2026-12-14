// Snapshot of the 10 most recent publications from the production CMS
// (GET https://pfm.cmsl-kookmin.com/api/v1/cms/publications?page=1&size=10, 2026-12-15).
// Embedded in the home page on purpose: the home Recent Achievements rotation does not call the API.
// To refresh, re-read the same endpoint and replace this list (keep CMS order: newest first).

export interface HomePublication {
  id: number;
  title: string;
  authors: string;
  journal: string;
  year: string;
  doi: string;
  abstract: string;
  /** Local copy of the CMS image, or null when the CMS record has no image. */
  image: string | null;
}

export const HOME_PUBLICATIONS: readonly HomePublication[] = [
  {
    "id": 156,
    "title": "Solvent-free, green synthesis of pharmaceutical heterocycles through CO2 fixation under atmospheric pressure and multi-component coupling by silver nanoparticles immobilized Zr(IV) MOF",
    "authors": "Nazir Ud Din Mir, Pritam Das, Pil-Ryung Cha, Shyam Biswas",
    "journal": "Sustainable Energy & Fuels",
    "year": "2026",
    "doi": "https://doi.org/10.1039/D6SE00553E",
    "abstract": "Incorporating metal nanoparticles (NPs) into metal–organic frameworks (MOFs) has become an essential strategy in catalysis, as the framework prevents aggregation, enhancing their stability and catalytic performance. In this study, silver nanoparticles were incorporated into a Zr(IV)-based MOF (denoted as 1) using a benzothiophene functionalized (H2L) linker under solvothermal conditions. Structural characterisation revealed that the MOF (1) adopts a three-dimensional framework with well-defined cages, providing accessible porosity for guest encapsulation. Leveraging from the strong affinity of silver for nitrogen- and sulphur-donor atoms in the framework, silver nanoparticles were successfully immobilised within these channels, forming 1′@Ag NPs. A combination of characterisation techniques, including PXRD, SEM, TEM, EDS, and BET surface area measurements, confirmed the uniform incorporation and distribution of Ag NPs inside the MOF without disrupting the overall crystallinity. Among other reported catalysts, 1′@Ag NPs sample exhibited the most effective catalytic performance toward CO2 fixation of propargylic amine into biologically active oxazolidinones and the multi-component coupling reaction, which involves the direct one-pot synthesis of propargyl amines from aldehydes, amines, and terminal alkynes under solvent-free conditions. Notably, this catalyst exhibited high activity and selectivity, with excellent recyclability, underscoring the stability imparted by the MOF matrix. This work therefore, highlights a practical approach to designing MOF-supported silver nano-catalysts with enhanced durability and efficiency for the conversion of CO2 into valuable chemicals and multicomponent organic transformations, such as the multi-component coupling, and provides a useful model for developing next-generation heterogeneous catalytic systems.",
    "image": null
  },
  {
    "id": 155,
    "title": "Unified Phase‐Field Framework for Antiferroelectric, Ferroelectric and Dielectric Phases: Application to HZO Thin Films",
    "authors": "P Pankaj, S Sugathan, J Kim, SJ Kim, PR Cha",
    "journal": "Advanced Functional Materials",
    "year": "2026",
    "doi": "https://doi.org/10.1002/adfm.77910",
    "abstract": "Hafnia-based thin films used in metal–insulator–metal capacitors often exhibit mixed phases: ferroelectric (FE), antiferroelectric (AFE), and dielectric (DE). A theoretical framework linking polycrystalline microstructure to ferroic switching in such mixed-phase systems remains lacking. Here, we develop a three-dimensional (3D) phase-field model that resolves grain topology, and evolves coupled macroscopic and staggered polarization order parameters under self-consistent electrostatics. In single-layer films, FE–AFE proximity, rather than long-range percolation, controls AFE switching. Vertical phase architecture provides a deterministic lever on the coercive field 𝐸𝑐, decomposing it into structural and electrostatic contributions: 𝐸ctotal =𝐸c0 −Δ⁢𝐸carch−Δ⁢𝐸celc, arising from interlayer gradient coupling and bound charges, respectively. The saturation electrostatic energy density 𝑈sat emerges as the dominant predictor of 𝐸𝑐 ≈−0.089 ⁢log10⁡(𝑈sat) +0.417 MV/cm and 𝑃𝑟. This shared dependence creates a trade-off between 𝐸𝑐 and 𝑃𝑟, defining a Pareto frontier that identifies the best-balanced architecture. These findings establish vertical phase architecture as a design parameter to reduce 𝐸𝑐 in such films.",
    "image": "/images/home-publications/adfm-77910-640.webp"
  },
  {
    "id": 154,
    "title": "Ta-doped cerium oxide electrocatalysts for enhanced oxygen evolution in anion exchange membrane water electrolysis",
    "authors": "JI Jeon, S Jo, P Das, D Kim, PR Cha, JI Sohn, J Hong",
    "journal": "Journal of Power Sources",
    "year": "2026",
    "doi": "https://doi.org/10.1016/j.jpowsour.2026.239995",
    "abstract": "Ceria (CeO2) is a promising OER electrocatalyst owing to its facile redox chemistry, oxophilicity, and ability to form oxygen vacancies (Ovs). However, pristine CeO2 has low electrical conductivity, limiting its catalytic performance. Therefore, defect engineering and electronic–structure modulation are essential strategies. Herein, we propose a simple electrochemical deposition method to fabricate tantalum–doped CeO2 (Ta−CeO2), exploiting the multivalent states of tantalum (Ta) to enhance activity for the alkaline OER and anion exchange membrane water electrolysis (AEMWE). Ta incorporation promotes electron transfer from Ta to Ce, generating low–valent Ce3+ species and abundant Ovs, thereby improving electrical conductivity and OER activity. The Ta−CeO2 catalyst exhibits enhanced reaction kinetics over pristine CeO2 and IrO2, as evidenced by a reduced Tafel slope of 65.5 mV dec−1 and a 184 mV overpotential at 10 mA cm−2. A theoretical overpotential decrease from 1.69 V to 1.14 V is predicted by DFT calculations, stemming from a 0.35 eV band gap reduction and optimized adsorption energetics for OER intermediates upon Ta doping. Practical AEMWE tests show that Ta−CeO2 reaches 1 A cm−2 at 1.72 V and exhibits a 3.49% voltage increment over 100 h, confirming its long−term stability.",
    "image": null
  },
  {
    "id": 153,
    "title": "A Metal–Organic Framework Catalyst Facilitating Transformation of CO2 and Styrene Oxide into Styrene Carbonate and Friedel–Crafts Alkylation",
    "authors": "Priti Bera, Kalimuthu Abirami Sundari, Veerappan Karthik, Pritam Das, Pil-Ryung Cha, Amarajothi Dhakshinamoorthy, Shyam Biswas",
    "journal": "Inorganic Chemistry",
    "year": "2025",
    "doi": "https://doi.org/10.1021/acs.inorgchem.5c01963",
    "abstract": "Carbon dioxide (CO2) is a major greenhouse gas that poses serious environmental and health risks. Converting CO2 into valuable chemicals or fuels offers a sustainable solution to reducing fossil fuel dependence. Metal–organic frameworks (MOFs) are efficient catalysts in CO2 cycloaddition due to their porosity, nitrogen-rich ligands, and dual Lewis acid–base active sites, enhancing catalytic efficiency and enabling efficient CO2 utilization. Therefore, we designed a stable microporous MOF with a nitrogen-rich ligand. This activated MOF (1′) demonstrates exceptional stability and high surface area, which is effective for the adsorption of CO2 molecules into its pore. The use of 1′ efficiently converts CO2 and epoxides into cyclic carbonates under moderate conditions, exhibiting an excellent catalytic performance. Catalyst 1′ showed outstanding catalytic activity even after a fourth cycle with a minimal loss of its activity.",
    "image": null
  },
  {
    "id": 152,
    "title": "Ion-Beam-Engineered ReS2 Nanosheets for Uric Acid Sensing",
    "authors": "Sandip De, Pritam Das, Olivier Plantevin, Shyamapada Patra, Durga Madhab Pani, Pil-Ryung Cha, Shyamal Chatterjee",
    "journal": "ACS Applied Nano Materials",
    "year": "2025",
    "doi": "https://doi.org/10.1021/acsanm.5c02939",
    "abstract": "Advancing the fundamental understanding and functional enhancement of two-dimensional (2D) materials is critical for the development of next-generation biosensors. In this work, we demonstrate an approach to modulate the physicochemical and electrochemical properties of ReS2 nanosheets through controlled low-energy nitrogen ion irradiation. By irradiating ReS2 nanosheets and depositing on screen-printed carbon electrodes at fluences of 1 × 1016 and 3 × 1016 ions/cm2, we achieved precise defect engineering and surface tuning, as revealed by a relevant characterization technique including FESEM, TEM, XRD, Raman spectroscopy, XPS, and UV–Vis spectroscopy. Monte Carlo simulations provided mechanistic insights into ion–solid interactions and defect formation, while wettability studies confirmed the significant modulation of surface energy. Electrochemical analyses revealed that ion-beam-treated samples exhibited superior performance.",
    "image": null
  },
  {
    "id": 151,
    "title": "Trifluoracetic Acid‐Driven (002) Facet Engineering of Zn Metal Powder Anodes for High‐Performance Aqueous Zinc‐Ion Batteries",
    "authors": "Ye‐Won Kim, Daehyun Kim, Geunwoo Kim, Pritam Das, Dong Il Kim, Hyeong Seop Jeong, Byeong Geun Kim, Yongjae Kwon, Younghwan Choi, Sangyeon Pak, Jin Pyo Hong, Pil‐Ryung Cha, John Hong",
    "journal": "Advanced Energy Materials",
    "year": "2025",
    "doi": "https://doi.org/10.1002/aenm.202504922",
    "abstract": "Zinc metal powder (ZnMP) anodes present significant advantages over conventional zinc foil anodes in aqueous zinc‐ion batteries (AZIBs), offering higher electrochemically active surface area and improved mass utilization. However, the 3D morphology of ZnMP particles poses challenges for crystallographic control, as their random orientations and large surface areas intensify hydrogen evolution reactions (HER), corrosion, and dendritic growth. Here, a dual‐functional etching strategy using trifluoroacetic acid (TFA) is reported to selectively modify ZnMP surfaces and enrich thermodynamically stable (002) crystal planes. Upon dissociation, TFA releases H+ ions that preferentially etch high‐energy facets, while CF3COO− anions selectively adsorb onto (002) planes, forming protective layers that stabilize the etching process. This treatment produces a distinctive stepped hexagonal morphology enriched in (002).",
    "image": null
  },
  {
    "id": 149,
    "title": "Hierarchical Ag Coating on Active Zinc Metal Powder Anodes via Galvanic Replacement for High-Performance Aqueous Zn-Ion Batteries",
    "authors": "Jeong, H.B., Kim, Y.W., Kim, G., Mohan, D., Cha, P.R., Hong, J.",
    "journal": "Small Structures",
    "year": "2025",
    "doi": "https://doi.org/10.1002/sstr.202500111",
    "abstract": "The energy storage performance of aqueous Zn-ion batteries (AZIBs) is heavily influenced by the condition of the Zn metal anode. While using Zn metal powder (ZnMP) with a larger surface area, as opposed to Zn metal foil, can enhance the energy density of AZIBs, it also introduces surface-related stability challenges. The increased surface area of ZnMP leads to more severe side reactions induced by free water and protruding dendrite growth, negatively impacting long-term cyclability. To address these issues, Ag nanosheets (AgNSs) of controlled size are uniformly coated onto ZnMP via a simple galvanic replacement reaction (GRR) between Ag and Zn. Additionally, trisodium citrate dihydrate (TCD) is used as a stabilizer (a metal-chelating agent) to regulate the GRR reaction rate. The slower reaction rate introduced by TCD ensures uniform and even deposition of AgNSs over the surface of ZnMP. The resulting AgNS-coated ZnMP (Ag@ZnMP) anodes exhibit superior electrochemical properties, including higher energy densities, reduced hydrogen evolution, and improved cycling. A Ag@ZnMP symmetric cell demonstrates outstanding operational stability, maintaining performance for over 800 h at a current density of 2 mA cm(-2) and a capacity of 1 mAh cm(-2). Furthermore, a Ag@ZnMP||MnO2 full-cell substantially enhances overall battery performance.",
    "image": null
  },
  {
    "id": 148,
    "title": "Development of Biodegradable Mg-Zn Alloys by Grain Refinement Through Extrusion",
    "authors": "Li, G., Kwon, H.Y., Suh, B.C., Han, H.S., Jeon, H., Cha, P.R., Kim, D.I., Seok, H.K., Kim, Y.C.",
    "journal": "JOM",
    "year": "2025",
    "doi": "https://doi.org/10.1007/s11837-025-07177-6",
    "abstract": "In this study, we have developed a biodegradable Mg-Zn alloy with good strength and elongation. Various Mg alloys have been developed over the years because of their excellent properties and biodegradability. However, their limited elongation and rapid corrosion limit their widespread use. In this study, a Mg-3 wt.% Zn alloy was developed, and its mechanical and corrosion properties were evaluated. The cast and solution-heat-treated Mg-3 wt.% Zn alloys were extruded from 180 to 350 degrees C. The ultimate tensile strength and yield stress exhibited maximum increase at 180 degrees C, while strain exhibited maximum increase at 200 degrees C. The minimum corrosion rate was also observed at 200 degrees C. However, the alloy extruded at 180 degrees C showed rapid corrosion during in vitro evaluation because of a second phase that precipitated during extrusion. The enhanced performance of the Mg-3 wt.% Zn alloys was attributed to grain refinement, which increased the mechanical properties by grain boundary strengthening and twinning and the corrosion resistance due to the rapid passivation kinetics.",
    "image": null
  },
  {
    "id": 147,
    "title": "Ultrafast and Universal Synthetic Route for Nanostructured Transition Metal Oxides Directly Grown on Substrates",
    "authors": "Lim, S.H., Kim, G., Cho, S., Kim, Y.K., Ko, E.B., Choi, S.Y., Heo, J.A., Kim, D., Yoo, H., Lee, S.Y.",
    "journal": "Advanced Materials",
    "year": "2025",
    "doi": "https://doi.org/10.1002/adma.202418407",
    "abstract": "Nanostructured transition metal oxides (NTMOs) have consistently piqued scientific interest for several decades due to their remarkable versatility across various fields. More recently, they have gained significant attention as materials employed for energy storage/harvesting devices as well as electronic devices. However, mass production of high-quality NTMOs in a well-controlled manner still remains challenging. Here, a universal, ultrafast, and solvent-free method is presented for producing highly crystalline NTMOs directly onto target substrates. The findings reveal that the growth mechanism involves the solidification of condensed liquid-phase TMO microdroplets onto the substrate under an oxygen-rich ambient condition. This enables a continuous process under ambient air conditions, allowing for processing within just a few tens of seconds per sample. Finally, it is confirmed that the method can be extended to the synthesis of various NTMOs and their related compounds.",
    "image": null
  },
  {
    "id": 144,
    "title": "Review of \"Integrated Computer-Aided Process Engineering Session in the 17th International Symposium on Novel and Nano Materials (ISNNM, 14-18 November 2022)\"",
    "authors": "Lee, Y.J., Cha, P.R., Kim, H.S., Choi, H.J.",
    "journal": "Materials Transactions",
    "year": "2025",
    "doi": "https://doi.org/10.2320/matertrans.MT-M2024133",
    "abstract": "The 17th International Symposium on Novel and Nano Materials (ISNNM) was held in Jeju, Korea from 14th to 18th November, 2022, and the proceedings for the session of \"Integrated Computer-Aided Process Engineering (ICAPE) were published in Feb, 2023, as a special issue of Materials Transactions (Vol. 64, No. 9). Following the first special issue, which covered the content of the ICAPE session at the International Symposium on Innovation in Materials Processing (ISIMP), this second special issue also presents various topics, including computational materials science, data-driven optimization, as well as experimental validation of optimized process. This article offers a concise overview of several key topics presented at the second special issue, including: macro-scale numerical analysis through finite element methods (FEM), and microstructure simulations using phase-field modelling (PFM), as well as various optimization methods such as machine learning (ML), artificial intelligence (AI), and design of experiments (DoE).",
    "image": null
  }
];
