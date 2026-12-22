/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab
 */
/**
 * Generated from measured refractiveindex.info optical tables (CC0 1.0).
 * Source: refractiveindex.info database (CC0 1.0) at commit e6d15e364f70de1cad8a96a20f75689f2fba8b21.
 * Conductors: complex IOR n + ik at 650 / 550 / 450 nm (R, G, B). Dielectrics: real n at the sodium D-line, 589.3 nm.
 * Tabulated data is linearly interpolated; formula datasets use their own dispersion equation.
 */
export type Rgb = readonly [number, number, number];
export interface MeasuredConductor {
    readonly n: Rgb;
    readonly k: Rgb;
    readonly dataset: string;
    readonly reference: string;
    readonly url: string;
}
export interface MeasuredDielectric {
    readonly nD: number;
    /** Abbe number V_d from the same dataset, when it covers 486-656 nm. */
    readonly abbe?: number;
    readonly dataset: string;
    readonly reference: string;
    readonly url: string;
}
export declare const OPTICAL_DATABASE_COMMIT = "e6d15e364f70de1cad8a96a20f75689f2fba8b21";
export declare const OPTICAL_SAMPLE_NM: {
    readonly r: 650;
    readonly g: 550;
    readonly b: 450;
    readonly dLine: 589.3;
};
export declare const MEASURED_CONDUCTORS: {
    readonly gold: {
        readonly n: readonly [0.1556, 0.4241, 1.3831];
        readonly k: readonly [3.6024, 2.4721, 1.9155];
        readonly dataset: "Au (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of the noble metals. Phys. Rev. B 6, 4370-4379 (1972)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Au&page=Johnson";
    };
    readonly silver: {
        readonly n: readonly [0.0522, 0.0596, 0.04];
        readonly k: readonly [4.4094, 3.5974, 2.6484];
        readonly dataset: "Ag (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of the noble metals. Phys. Rev. B 6, 4370-4379 (1972)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Ag&page=Johnson";
    };
    readonly copper: {
        readonly n: readonly [0.2378, 1.0066, 1.2404];
        readonly k: readonly [3.6264, 2.5823, 2.3929];
        readonly dataset: "Cu (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of the noble metals. Phys. Rev. B 6, 4370-4379 (1972)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Cu&page=Johnson";
    };
    readonly aluminum: {
        readonly n: readonly [1.558, 1.0152, 0.6332];
        readonly k: readonly [7.7124, 6.6273, 5.4544];
        readonly dataset: "Al (Rakic)";
        readonly reference: "A. D. Rakic. Algorithm for the determination of intrinsic optical constants of metal films: application to aluminum. Appl. Opt. 34, 4755-4767 (1995)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Al&page=Rakic";
    };
    readonly iron: {
        readonly n: readonly [2.9114, 2.9497, 2.5845];
        readonly k: readonly [3.0893, 2.9318, 2.767];
        readonly dataset: "Fe (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of transition metals: Ti, V, Cr, Mn, Fe, Co, Ni, and Pd. Phys. Rev. B 9, 5056-5070 (1974)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Fe&page=Johnson";
    };
    readonly titanium: {
        readonly n: readonly [2.7407, 2.5418, 2.267];
        readonly k: readonly [3.8143, 3.4345, 3.0385];
        readonly dataset: "Ti (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of transition metals: Ti, V, Cr, Mn, Fe, Co, Ni, and Pd. Phys. Rev. B 9, 5056-5070 (1974)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Ti&page=Johnson";
    };
    readonly chromium: {
        readonly n: readonly [3.1071, 3.1812, 2.323];
        readonly k: readonly [3.3314, 3.3291, 3.135];
        readonly dataset: "Cr (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of transition metals: Ti, V, Cr, Mn, Fe, Co, Ni, and Pd. Phys. Rev. B 9, 5056-5070 (1974)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Cr&page=Johnson";
    };
    readonly nickel: {
        readonly n: readonly [1.99, 1.9212, 1.729];
        readonly k: readonly [4.2086, 3.6158, 2.9435];
        readonly dataset: "Ni (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of transition metals: Ti, V, Cr, Mn, Fe, Co, Ni, and Pd. Phys. Rev. B 9, 5056-5070 (1974)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Ni&page=Johnson";
    };
    readonly platinum: {
        readonly n: readonly [2.3699, 2.0908, 1.8511];
        readonly k: readonly [4.2536, 3.7036, 3.1398];
        readonly dataset: "Pt (Rakic-LD)";
        readonly reference: "A. D. Rakic, A. B. Djurisic, J. M. Elazar, M. L. Majewski. Optical properties of metallic films for vertical-cavity optoelectronic devices. Appl. Opt. 37, 5271-5283 (1998) [Calculation script (Python)]";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Pt&page=Rakic-LD";
    };
    readonly mercury: {
        readonly n: readonly [2.0733, 1.5523, 1.0606];
        readonly k: readonly [5.3383, 4.651, 3.8628];
        readonly dataset: "Hg (Inagaki)";
        readonly reference: "T. Inagaki, E. T. Arakawa, and M. W. Williams. Optical properties of liquid mercury. Phys. Rev. B 23, 5246-5262 (1981)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Hg&page=Inagaki";
    };
    readonly silicon: {
        readonly n: readonly [3.8515, 4.087, 4.6784];
        readonly k: readonly [0.0165, 0.0409, 0.1485];
        readonly dataset: "Si (Aspnes)";
        readonly reference: "D. E. Aspnes and A. A. Studna. Dielectric functions and optical parameters of Si, Ge, GaP, GaAs, GaSb, InP, InAs, and InSb from 1.5 to 6.0 eV. Phys. Rev. B 27, 985-1009 (1983)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Si&page=Aspnes";
    };
    readonly cobalt: {
        readonly n: readonly [2.2371, 2.0524, 1.7365];
        readonly k: readonly [4.2357, 3.8242, 3.2745];
        readonly dataset: "Co (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of transition metals: Ti, V, Cr, Mn, Fe, Co, Ni, and Pd. Phys. Rev. B 9, 5056-5070 (1974)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Co&page=Johnson";
    };
    readonly palladium: {
        readonly n: readonly [1.7893, 1.6412, 1.408];
        readonly k: readonly [4.375, 3.8455, 3.254];
        readonly dataset: "Pd (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of transition metals: Ti, V, Cr, Mn, Fe, Co, Ni, and Pd. Phys. Rev. B 9, 5056-5070 (1974)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Pd&page=Johnson";
    };
    readonly tungsten: {
        readonly n: readonly [3.6714, 3.5221, 3.3149];
        readonly k: readonly [2.9325, 2.7414, 2.516];
        readonly dataset: "W (Weaver)";
        readonly reference: "J. H. Weaver, C. G. Olson, D. W. Lynch. Optical properties of crystalline tungsten. Phys. Rev. B 12, 1293-1297 (1975) (Data points extracted from a figure)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=W&page=Weaver";
    };
    readonly lead: {
        readonly n: readonly [1.91, 1.83, 1.44];
        readonly k: readonly [3.51, 3.4, 3.18];
        readonly dataset: "Pb (Golovashkin-293K)";
        readonly reference: "A. I. Golovashkin and G. P. Motulevich. Optical properties of lead in the visible and infrared spectral ranges, Sov. Phys. JETP 26, 881-887 (1968)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Pb&page=Golovashkin-293K";
    };
    readonly magnesium: {
        readonly n: readonly [0.4416, 0.315, 0.2192];
        readonly k: readonly [6.0633, 5.0363, 4.0295];
        readonly dataset: "Mg (Hagemann)";
        readonly reference: "H.-J. Hagemann, W. Gudat, and C. Kunz. Optical constants from the far infrared to the x-ray region: Mg, Al, Cu, Ag, Au, Bi, C, and Al2O3. J. Opt. Soc. Am. 65, 742-744 (1975)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Mg&page=Hagemann";
    };
    readonly molybdenum: {
        readonly n: readonly [3.45, 3.47, 2.84];
        readonly k: readonly [3.67, 3.56, 3.51];
        readonly dataset: "Mo (Kirillova)";
        readonly reference: "M. M. Kirillova, L. V. Nomerovannaya, M. M. Noskov. Optical properties of molybdenum single crystals , Sov. Phys. JETP 33, 1210-1214 (1971)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Mo&page=Kirillova";
    };
    readonly vanadium: {
        readonly n: readonly [3.3121, 3.9948, 3.5865];
        readonly k: readonly [3.075, 3.0388, 3.4615];
        readonly dataset: "V (Johnson)";
        readonly reference: "P. B. Johnson and R. W. Christy. Optical constants of transition metals: Ti, V, Cr, Mn, Fe, Co, Ni, and Pd. Phys. Rev. B 9, 5056-5070 (1974)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=V&page=Johnson";
    };
    readonly rhodium: {
        readonly n: readonly [2.1936, 1.9667, 1.7507];
        readonly k: readonly [5.7401, 5.0156, 4.4523];
        readonly dataset: "Rh (Weaver)";
        readonly reference: "J. H. Weaver, C. G. Olson, D. W. Lynch. Optical investigation of the electronic structure of bulk Rh and Ir. Phys. Rev. B 15, 4115 (1977)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Rh&page=Weaver";
    };
    readonly iridium: {
        readonly n: readonly [2.531, 2.149, 1.757];
        readonly k: readonly [5.234, 4.704, 3.992];
        readonly dataset: "Ir (Roberts)";
        readonly reference: "Dr. Errol F. I. Roberts private communications. Unpublished data measured at City of London Polytechnic in 1986.";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Ir&page=Roberts";
    };
    readonly beryllium: {
        readonly n: readonly [3.4404, 3.3462, 3.0797];
        readonly k: readonly [3.192, 3.1518, 3.1434];
        readonly dataset: "Be (Rakic-LD)";
        readonly reference: "A. D. Rakic, A. B. Djurisic, J. M. Elazar, M. L. Majewski. Optical properties of metallic films for vertical-cavity optoelectronic devices. Appl. Opt. 37, 5271-5283 (1998) [Calculation script (Python)]";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Be&page=Rakic-LD";
    };
    readonly germanium: {
        readonly n: readonly [5.3165, 5.1603, 4.0556];
        readonly k: readonly [0.6606, 2.1983, 2.2069];
        readonly dataset: "Ge (Aspnes)";
        readonly reference: "D. E. Aspnes and A. A. Studna. Dielectric functions and optical parameters of Si, Ge, GaP, GaAs, GaSb, InP, InAs, and InSb from 1.5 to 6.0 eV. Phys. Rev. B 27, 985-1009 (1983)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Ge&page=Aspnes";
    };
    readonly brass: {
        readonly n: readonly [0.444, 0.527, 1.094];
        readonly k: readonly [3.695, 2.765, 1.829];
        readonly dataset: "Cu-Zn (Querry-Cu70Zn30)";
        readonly reference: "M. R. Querry. Optical constants, Contractor Report CRDC-CR-85034 (1985)";
        readonly url: "https://refractiveindex.info/?shelf=other&book=Cu-Zn&page=Querry-Cu70Zn30";
    };
    readonly bronze: {
        readonly n: readonly [0.32, 0.519, 0.98];
        readonly k: readonly [3.396, 2.415, 1.945];
        readonly dataset: "Cu-Zn (Querry-Cu90Zn10)";
        readonly reference: "M. R. Querry. Optical constants, Contractor Report CRDC-CR-85034 (1985)";
        readonly url: "https://refractiveindex.info/?shelf=other&book=Cu-Zn&page=Querry-Cu90Zn10";
    };
    readonly "stainless-steel": {
        readonly n: readonly [2.4401, 2.044, 1.6778];
        readonly k: readonly [4.182, 3.6732, 3.117];
        readonly dataset: "stainless_steel (Karlsson-austenitic)";
        readonly reference: "Bjorn Karlsson, Carl G. Ribbing. Optical constants and spectral selectivity of stainless steel and its oxides. J. Appl. Phys. 53, 6340-6346 (1982) (Data extracted from a figure)";
        readonly url: "https://refractiveindex.info/?shelf=other&book=stainless_steel&page=Karlsson-austenitic";
    };
    readonly electrum: {
        readonly n: readonly [0.3029, 0.3093, 0.5605];
        readonly k: readonly [4.0325, 3.1105, 1.9849];
        readonly dataset: "Au-Ag (Rioux-Au50Ag50)";
        readonly reference: "D. Rioux, S. Vallieres, S. Besner, P. Munoz, E. Mazur, M. Meunier. An analytic model for the dielectric function of Au, Ag, and their alloys. Adv. Opt. Mater. 2, 176-182 (2014) (See Supporting information for MATLAB model)";
        readonly url: "https://refractiveindex.info/?shelf=other&book=Au-Ag&page=Rioux-Au50Ag50";
    };
};
export declare const MEASURED_DIELECTRICS: {
    readonly water: {
        readonly nD: 1.3324;
        readonly dataset: "H2O (Hale)";
        readonly reference: "G. M. Hale and M. R. Querry. Optical constants of water in the 200-nm to 200-um wavelength region. Appl. Opt. 12, 555-563 (1973) See also Segelstein 1981 for more recent data from the same group.";
        readonly url: "https://refractiveindex.info/?shelf=main&book=H2O&page=Hale";
    };
    readonly ice: {
        readonly nD: 1.3097;
        readonly dataset: "H2O (Warren-2008)";
        readonly reference: "S. G. Warren and R. E. Brandt. Optical constants of ice from the ultraviolet to the microwave: A revised compilation. J. Geophys. Res. 113, D14220 (2008) Optical constants available online at https://atmos.washington.edu/ice_optical_constants/";
        readonly url: "https://refractiveindex.info/?shelf=main&book=H2O&page=Warren-2008";
    };
    readonly diamond: {
        readonly nD: 2.4166;
        readonly dataset: "C (Phillip)";
        readonly reference: "H. R. Phillip and E. A. Taft. Kramers-Kronig analysis of reflectance data for diamond. Phys. Rev. 136, A1445-A1448 (1964)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=C&page=Phillip";
    };
    readonly sapphire: {
        readonly nD: 1.7681;
        readonly abbe: 72.3;
        readonly dataset: "Al2O3 (Malitson-o)";
        readonly reference: "I. H. Malitson and M. J. Dodge. Refractive index and birefringence of synthetic sapphire. J. Opt. Soc. Am. 62, 1405 (1972)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Al2O3&page=Malitson-o";
    };
    readonly "fused-silica": {
        readonly nD: 1.4584;
        readonly abbe: 67.8;
        readonly dataset: "SiO2 (Malitson)";
        readonly reference: "I. H. Malitson. Interspecimen comparison of the refractive index of fused silica. J. Opt. Soc. Am. 55, 1205-1208 (1965)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=SiO2&page=Malitson";
    };
    readonly quartz: {
        readonly nD: 1.5442;
        readonly abbe: 69.7;
        readonly dataset: "SiO2 (Ghosh-o)";
        readonly reference: "G. Ghosh. Dispersion-equation coefficients for the refractive index and birefringence of calcite and quartz crystals. Opt. Commun. 163, 95-102 (1999)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=SiO2&page=Ghosh-o";
    };
    readonly calcite: {
        readonly nD: 1.6583;
        readonly abbe: 49.9;
        readonly dataset: "CaCO3 (Ghosh-o)";
        readonly reference: "G. Ghosh. Dispersion-equation coefficients for the refractive index and birefringence of calcite and quartz crystals. Opt. Commun. 163, 95-102 (1999)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=CaCO3&page=Ghosh-o";
    };
    readonly fluorite: {
        readonly nD: 1.4338;
        readonly abbe: 95.3;
        readonly dataset: "CaF2 (Li)";
        readonly reference: "H. H. Li. Refractive index of alkaline earth halides and its wavelength and temperature derivatives. J. Phys. Chem. Ref. Data 9, 161-289 (1980) and references therein. * Sellmeier formula is derived by critical analysis of experimental data from several sources.";
        readonly url: "https://refractiveindex.info/?shelf=main&book=CaF2&page=Li";
    };
    readonly "rock-salt": {
        readonly nD: 1.5441;
        readonly abbe: 42.9;
        readonly dataset: "NaCl (Li)";
        readonly reference: "H. H. Li. Refractive index of alkali halides and its wavelength and temperature derivatives. J. Phys. Chem. Ref. Data 5, 329-528 (1976) and references therein. * Sellmeier formula is derived by critical analysis of experimental data from several sources.";
        readonly url: "https://refractiveindex.info/?shelf=main&book=NaCl&page=Li";
    };
    readonly "cubic-zirconia": {
        readonly nD: 2.1744;
        readonly dataset: "ZrO2 (Bodurov)";
        readonly reference: "I. Bodurov, I. Vlaeva, A. Viraneva, T. Yovcheva, S. Sainov. Modified design of a laser refractometer. Nanoscience & Nanotechnology 16, 31-33 (2016)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=ZrO2&page=Bodurov";
    };
    readonly moissanite: {
        readonly nD: 2.6474;
        readonly dataset: "SiC (Wang-6H-o)";
        readonly reference: "S. Wang, M. Zhan, G. Wang, H. Xuan, W. Zhang, C. Liu, C. Xu, Y. Liu, Z. Wei, X. Chen. 4H-SiC: A new nonlinear material for midinfrared lasers. Laser Photonics Rev. 7, 831-838 (2013)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=SiC&page=Wang-6H-o";
    };
    readonly spinel: {
        readonly nD: 1.7161;
        readonly abbe: 60.7;
        readonly dataset: "MgAl2O4 (Tropf)";
        readonly reference: "W. J. Tropf and M. E. Thomas, Magnesium aluminum spinel (MgAlO4), in E. D. Palik (ed.), Handbook of Optical Constants of Solids II, Academic Press, Orlando, 1991, pp. 881-8952) Handbook of Optics, 3rd edition, Vol. 4. McGraw-Hill 2009* Ref. 2 provides improved Sellmeier equation based on data from Ref. 1";
        readonly url: "https://refractiveindex.info/?shelf=main&book=MgAl2O4&page=Tropf";
    };
    readonly yag: {
        readonly nD: 1.8326;
        readonly abbe: 52.6;
        readonly dataset: "Y3Al5O12 (Zelmon)";
        readonly reference: "D. E. Zelmon, D. L. Small and R. Page. Refractive-index measurements of undoped yttrium aluminum garnet from 0.4 to 5.0 um. Appl. Opt. 37, 4933-4935 (1998)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Y3Al5O12&page=Zelmon";
    };
    readonly rutile: {
        readonly nD: 2.6129;
        readonly dataset: "TiO2 (Devore-o)";
        readonly reference: "J. R. Devore. Refractive indices of rutile and sphalerite. J. Opt. Soc. Am. 41, 416-419 (1951)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=TiO2&page=Devore-o";
    };
    readonly "crown-glass-bk7": {
        readonly nD: 1.5167;
        readonly abbe: 64.2;
        readonly dataset: "SCHOTT-optical (N-BK7)";
        readonly reference: "SCHOTT Zemax catalog 2017-01-20b (obtained from http://www.schott.com) See also SCHOTT glass data sheets";
        readonly url: "https://refractiveindex.info/?shelf=specs&book=SCHOTT-optical&page=N-BK7";
    };
    readonly "flint-glass-f2": {
        readonly nD: 1.6199;
        readonly abbe: 36.4;
        readonly dataset: "SCHOTT-optical (F2)";
        readonly reference: "SCHOTT Zemax catalog 2017-01-20b (obtained from http://www.schott.com)See also SCHOTT glass data sheets";
        readonly url: "https://refractiveindex.info/?shelf=specs&book=SCHOTT-optical&page=F2";
    };
    readonly "dense-flint-sf11": {
        readonly nD: 1.7845;
        readonly abbe: 25.7;
        readonly dataset: "SCHOTT-optical (N-SF11)";
        readonly reference: "SCHOTT Zemax catalog 2017-01-20b (obtained from http://www.schott.com)See also SCHOTT glass data sheets";
        readonly url: "https://refractiveindex.info/?shelf=specs&book=SCHOTT-optical&page=N-SF11";
    };
    readonly "borosilicate-glass": {
        readonly nD: 1.4714;
        readonly abbe: 66;
        readonly dataset: "SCHOTT-misc (BOROFLOAT33)";
        readonly reference: "BOROFLOAT 33 - Optical Properties, June 2021 (obtained from http://www.schott.com). Refractive index: Fit of numerical data with Sellmeier equation - Mikhail Polyanskiy Extinction coefficient: Transmission data extracted from figures and converted to k values - Mikhail Polyanskiy";
        readonly url: "https://refractiveindex.info/?shelf=specs&book=SCHOTT-misc&page=BOROFLOAT33";
    };
    readonly "soda-lime-glass": {
        readonly nD: 1.5233;
        readonly dataset: "soda-lime (Rubin-clear)";
        readonly reference: "M. Rubin. Optical properties of soda lime silica glasses. Sol. Energy Mater. 12, 275-288 (1985)";
        readonly url: "https://refractiveindex.info/?shelf=glass&book=soda-lime&page=Rubin-clear";
    };
    readonly "acrylic-pmma": {
        readonly nD: 1.4905;
        readonly abbe: 53.2;
        readonly dataset: "poly_methyl_methacrylate (Sultanova)";
        readonly reference: "N. Sultanova, S. Kasarova, I. Nikolov. Dispersion properties of optical polymers. Acta Physica Polonica A 116, 585-587 (2009) (fit of the experimental data with the Sellmeier dispersion formula: Mikhail Polyanskiy)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=poly_methyl_methacrylate&page=Sultanova";
    };
    readonly polycarbonate: {
        readonly nD: 1.5846;
        readonly abbe: 27.9;
        readonly dataset: "polycarbonate (Sultanova)";
        readonly reference: "N. Sultanova, S. Kasarova, I. Nikolov. Dispersion properties of optical polymers. Acta Physica Polonica A 116, 585-587 (2009) (fit of the experimental data with the Sellmeier dispersion formula: Mikhail Polyanskiy)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=polycarbonate&page=Sultanova";
    };
    readonly polystyrene: {
        readonly nD: 1.5915;
        readonly abbe: 29.5;
        readonly dataset: "polystyrene (Sultanova)";
        readonly reference: "N. Sultanova, S. Kasarova, I. Nikolov. Dispersion properties of optical polymers. Acta Physica Polonica A 116, 585-587 (2009) (fit of the experimental data with the Sellmeier dispersion formula: Mikhail Polyanskiy)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=polystyrene&page=Sultanova";
    };
    readonly pet: {
        readonly nD: 1.5691;
        readonly dataset: "polyethylene_terephthalate (Zhang)";
        readonly reference: "X. Zhang, J. Qiu, X. Li, J. Zhao, L. Liu. Complex refractive indices measurements of polymers in visible and near-infrared bands. Appl. Opt. 59, 2337-2344 (2020) (0.4-2 um)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=polyethylene_terephthalate&page=Zhang";
    };
    readonly pvc: {
        readonly nD: 1.5424;
        readonly dataset: "polyvinil_chloride (Zhang)";
        readonly reference: "X. Zhang, J. Qiu, X. Li, J. Zhao, L. Liu. Complex refractive indices measurements of polymers in visible and near-infrared bands. Appl. Opt. 59, 2337-2344 (2020) (0.4-2 um)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=polyvinil_chloride&page=Zhang";
    };
    readonly pla: {
        readonly nD: 1.4585;
        readonly dataset: "polylactic_acid (Bodurov)";
        readonly reference: "I. Bodurov, I. Vlaeva, A. Viraneva, T. Yovcheva, S. Sainov. Modified design of a laser refractometer. Nanosci. Nanotechnol. 16, 31-33 (2016)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=polylactic_acid&page=Bodurov";
    };
    readonly acetone: {
        readonly nD: 1.3591;
        readonly abbe: 54.5;
        readonly dataset: "acetone (Rheims)";
        readonly reference: "J. Rheims, J Koser, T Wriedt. Refractive-index measurements in the near-IR using an Abbe refractometer. Meas. Sci. Technol. 8, 601-605 (1997)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=acetone&page=Rheims";
    };
    readonly ethanol: {
        readonly nD: 1.3616;
        readonly abbe: 59.4;
        readonly dataset: "ethanol (Rheims)";
        readonly reference: "J. Rheims, J Koser, T Wriedt. Refractive-index measurements in the near-IR using an Abbe refractometer. Meas. Sci. Technol. 8, 601-605 (1997)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=ethanol&page=Rheims";
    };
    readonly toluene: {
        readonly nD: 1.4966;
        readonly abbe: 32.2;
        readonly dataset: "toluene (Kedenburg)";
        readonly reference: "S. Kedenburg, M. Vieweg, T. Gissibl, H. Giessen. Linear refractive index and absorption measurements of nonlinear optical liquids in the visible and near-infrared spectral region. Opt. Mater. Express 2, 1588-1611 (2012)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=toluene&page=Kedenburg";
    };
    readonly octane: {
        readonly nD: 1.3988;
        readonly dataset: "octane (Kerl-293K)";
        readonly reference: "K. Kerl and H. Varchmin. Refractive index dispersion (RID) of some liquids in the UV/VIS between 20C and 60C. J. Mol. Struct. 349, 257-260 (1995)";
        readonly url: "https://refractiveindex.info/?shelf=organic&book=octane&page=Kerl-293K";
    };
    readonly blood: {
        readonly nD: 1.3496;
        readonly dataset: "blood (Liu)";
        readonly reference: "S. Liu, Z. Deng, J. Li, J. Wang, N. Huang, R. Cui, Q. Zhang, J. Mei, W. Zhou, C. Zhang, Q. Ye, J. Tian. Measurement of the refractive index of whole blood and its components for a continuous spectral region. J. Biomed. Opt. 24, 035003 (2019)";
        readonly url: "https://refractiveindex.info/?shelf=other&book=blood&page=Liu";
    };
    readonly hematite: {
        readonly nD: 3.3145;
        readonly dataset: "Fe2O3 (Querry-o)";
        readonly reference: "M. R. Querry. Optical constants, Contractor Report CRDC-CR-85034 (1985)";
        readonly url: "https://refractiveindex.info/?shelf=main&book=Fe2O3&page=Querry-o";
    };
    readonly "silk-fibroin": {
        readonly nD: 1.547;
        readonly dataset: "Bombyx_mori (Bucciarelli-rSF_H2O)";
        readonly reference: "A. Bucciarelli, V. Mulloni, D.Maniglio, R. K. Pal, V. K. Yadavalli, A. Motta, A. Quarant. A comparative study of the refractive index of silk protein thin films towards biomaterial based optical devices. Opt. Mater. 78, 407-414 (2018)";
        readonly url: "https://refractiveindex.info/?shelf=other&book=Bombyx_mori&page=Bucciarelli-rSF_H2O";
    };
};
export type MeasuredConductorId = keyof typeof MEASURED_CONDUCTORS;
export type MeasuredDielectricId = keyof typeof MEASURED_DIELECTRICS;
