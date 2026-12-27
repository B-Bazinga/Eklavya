/**
 * The pictograms a teacher can put into a diagram. Their order is the order on
 * the drawn sheets (`design/assets/raw/doodles-*`), five in a row.
 * After the colon: other words that mean the same picture.
 */
const SHEETS = {
  nature: "sun:sunlight,sunshine,solar|moon:lunar,night|rain:cloud,clouds,weather,rainfall|lightning:electricity,electric,current,thunder|star:stars|leaf:chloroplast,photosynthesis|tree:trees,forest,wood|seedling:seed,plant,plants,growth,sprout|flower:pollen,blossom|wheat:grain,crop,farm,farming,rice,agriculture|drop:water,liquid,droplet,h2o|wave:waves,sea,ocean,tide|mountain:mountains,hill,himalaya|fire:flame,heat,burning,combustion|earth:planet,world,globe|wind:air,gas,breeze,atmosphere|rock:stone,mineral,ore|volcano:magma,lava,eruption|snowflake:ice,snow,cold,frozen|river:stream,rivers",
  life: "eye:eyes,vision,retina|ear:ears,hearing|brain:mind,neuron,memory|heart:cardiac|lungs:lung,breathing,respiration|bone:bones,skeleton,calcium|hand:hands|person:student,user,human,citizen,worker,you|people:society,crowd,population,public,citizens,parliament|tooth:teeth,enamel|cell:cells,nucleus,cytoplasm|dna:gene,genes,genome,rna,chromosome|bacteria:bacterium,microbe,microbes,lactobacillus|virus:viruses,pathogen,antigen|egg:ovum|fish:fishes|bird:birds|cow:cattle,milk|bee:bees,insect|elephant:animal,animals",
  science: "battery:batteries,charge,atp,energy|bulb:idea,lamp,lightbulb|magnet:magnetic,magnetism|gear:machine,engine,motor,process,mechanism|atom:atoms,electron,electrons,nuclear,molecule|flask:chemical,acid,reaction,chemistry,solution|testtube:sample,reagent,enzyme|thermometer:temperature,warm|microscope:lab,laboratory|telescope:astronomy|lens:search,magnifier,magnifying,zoom|prism:spectrum,refraction|spring:elastic,oscillation|pulley:lift|wheel:rotation,axle|rocket:launch,spacecraft|satellite:orbit,gps|computer:server,laptop,program,software,cpu,app|phone:mobile,smartphone|tower:signal,radio,network,antenna,internet",
  world: "coins:coin,money,price,cost,profit,rupee,rupees|notes:cash,banknotes,loan,income,salary|bank:rbi,treasury,court|factory:industry,production,plant_factory|house:home,household|shop:store,market,merchant,seller|temple:religion,dharma|crown:king,queen,empire,emperor,kingdom|scales:justice,law,balance,equality|book:books,textbook,knowledge|scroll:constitution,treaty,document,letter|map:territory,country,geography|key:password,secret|lock:security,encryption,locked|clock:time,hour,duration|bread:food,carbohydrate,starch|curd:yogurt,bowl,dahi|train:railway,railways,transport|ship:trade,colony,export,boat|bicycle:cycle_ride,bike",
} as const;

export const DOODLES: Record<keyof typeof SHEETS, string[]> = Object.fromEntries(Object.entries(SHEETS).map(([sheet, all]) => [sheet, all.split("|").map((d) => d.split(":")[0]!)])) as never;
export const DOODLE_NAMES = Object.values(DOODLES).flat();

const WORDS = new Map<string, string>();
for (const all of Object.values(SHEETS)) for (const d of all.split("|")) {
  const [name, more = ""] = d.split(":") as [string, string?];
  for (const w of [name, ...more.split(",")]) if (w) WORDS.set(w, name);
}
/** Pictures that say one definite thing and are wrong for everything else. */
const STRICT = new Set([...DOODLES.life, "moon", "star", "flower", "crown", "temple"]);
const known = (word: string) => WORDS.get(word) ?? WORDS.get(word.replace(/s$/, "")) ?? null;

/** The pictogram that a teacher named, or one that surely fits a short English name. */
export function doodleOf(m: { icon?: string; id: string; text: string }): string | null {
  if (m.icon === "none") return null;
  const label = m.text.toLowerCase();
  const id = m.id.toLowerCase().replace(/_\d+$/, "");
  const words = label.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  // The last word of a name says what the thing is: "leaf cell" is a cell, "cell wall" is a wall.
  const own = known(id) ?? (words.length < 4 ? known(words.at(-1) ?? "") ?? (words.length === 2 ? known(words[0]!) : null) : null);
  if (!m.icon) return own;
  if (own) return own;
  // "PSI" is no moon and "NADPH" no brain. Models like to decorate, so these need a name that fits.
  const named = known(m.icon.toLowerCase());
  if (!named || /^[A-Z][A-Za-z]?[A-Z0-9₀-₉+⁺⁻-]*$/.test(m.text.trim())) return null;
  return STRICT.has(named) && !words.some((w) => known(w) === named) ? null : named;
}
