// Adivina «chico» o «chica» por el nombre de pila. Solo es una sugerencia: el profesor la revisa.
// Devuelve null si el nombre es dudoso (Álex, Dani, Sasha…) o desconocido.

const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-zñ]/g, "");
const lista = t => new Set(t.split(/\s+/).filter(Boolean));

// Chicas cuyo nombre no termina en «a» (o que acaba en «o»)
const CHICA = lista(`
  carmen isabel raquel pilar rocio mercedes ines beatriz belen consuelo dolores lourdes marisol miriam myriam noemi ruth rut
  esther ester abigail judith edith iris irene leire leyre edurne ane maite irati maialen itsaso uxue garazi nahia naia nerea
  zoe chloe abril nicole nicol nicolle michelle ashley emily evelyn jennifer kimberly allison lizbeth lisbeth lizeth sharon
  rachel ingrid astrid carol mabel maribel angeline jasmine yasmin yasmine jazmin jannat kenza genesis scarlet scarlett
  britanny brittany nelly inmaculada encarnacion asuncion concepcion rosario amparo socorro cielo luz paz mar sol nieves
  montserrat montse elisabeth elisabet salome chantal ivette ivet dulce gisele desiree aimee naomi flor yanire dayanne nayeli
  yamilet estefani estefany mery ruby lucy kelly nancy dafne caroline adele joy grace noa mae belle anabel isabelle
  lilian vivian miren arantzazu itziar begona ainhoa amaya maider oihane ruth jade margot ines raquel yolanda
`);

// Chicos cuyo nombre no termina en «o» (o que acaba en «a»)
const CHICO = lista(`
  adrian aaron abdullah abdallah aday aitor andres angel brandon carlos cristopher christopher kristopher daniel david denys
  denis dewins emilio gabriel german haron harun iker ivan izan izzan javier joaquin jorge jose juan luis lucas manuel marcos
  martin marwan matias max miguel nicolas oscar rance raniel rayan richard robert ruben saul sixto sofian tatul teo tomas
  tristan unai yassir yasir zack zak zayd zaid borja luca nicola joshua bautista isaac ismael samuel joel noel abel axel adel
  yeray ayoze jairo eric erik marc pau jordi oriol nil biel pol enric xavier inaki ander gorka mikel jon asier eneko ibai
  aimar julen mateo leo bruno thiago tiago santiago gael mohamed mohammed muhammad mohammad ahmed ahmad omar youssef yusuf
  hamza bilal ilyas ilias ayoub adam amir karim said mehdi anas rachid hassan hussein ali mustafa taha eliot elliot kevin
  brian bryan jonathan jhon john michael james steven alan alain gerard cesar victor hector felix alexander raul rafael
  israel josue moises jesus ezequiel nahuel fran ignacio nacho ramon simon sebastian cristian christian fabian julian
  damian dorian florian imanol pelayo iago yago kilian killian liam noah ethan dylan ian owen aiden logan oliver enzo gian
  alessandro aleix marko prince joan jan nael adri izan dairon yoel jael
`);

// Dudosos: no se adivinan
const DUDOSO = lista("alex alexis dani sasha ariel cris eli robin paris alaa andy charlie sam toni");

const SALTAR = lista("de del la las los y mª ma");

/** Sexo según una palabra del nombre: "chico", "chica", "dudoso" o null si no se sabe. */
function porPalabra(p) {
  if (!p || SALTAR.has(p)) return null;
  if (DUDOSO.has(p)) return "dudoso";
  if (CHICA.has(p)) return "chica";
  if (CHICO.has(p)) return "chico";
  if (p.endsWith("a")) return "chica";
  if (p.endsWith("o")) return "chico";
  return null;
}

/** "Apellidos, Nombre" (o solo el nombre) → "chico" | "chica" | null. */
export function adivinarSexo(nombreCompleto) {
  const s = String(nombreCompleto || "");
  const pila = s.includes(",") ? s.slice(s.lastIndexOf(",") + 1) : s;
  const crudo = pila.trim().toLowerCase();
  if (/^(mª|m\.ª|ma\.)\s/.test(crudo)) return "chica"; // Mª José
  for (const palabra of pila.trim().split(/\s+/).map(norm)) {
    const r = porPalabra(palabra);
    if (r === "chico" || r === "chica") return r;
    if (r === "dudoso") continue; // probar con el segundo nombre
  }
  return null;
}
