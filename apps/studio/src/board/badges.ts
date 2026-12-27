import { doodleOf } from "@eklavya/engine";
import {
  AiBrain01Icon, AnalyticsUpIcon, AtomIcon, BacteriaIcon, BankIcon, BatteryFullIcon, Bicycle01Icon, BirdIcon, Bone01Icon, Book02Icon, BreadIcon, Bug01Icon, BulbIcon, Calendar03Icon, CargoShipIcon,
  CellsIcon, Certificate01Icon, Chemistry01Icon, Clock01Icon, CloudIcon, Coins01Icon, ComputerIcon, CrownIcon, DentalToothIcon, DnaIcon, DropletIcon, EarIcon, EarthIcon, EggIcon, ElectricTower01Icon, EyeIcon,
  Factory01Icon, FastWindIcon, FireIcon, FishIcon, FlashIcon, FlowerIcon, HeartIcon, Home01Icon, HospitalIcon, JusticeScale01Icon, Key01Icon, KidneysIcon, Leaf01Icon, LiverIcon, LungsIcon, Magnet01Icon, MapsIcon,
  MicroscopeIcon, MilkBottleIcon, Money01Icon, Moon02Icon, MountainIcon, NuclearPowerIcon, OilBarrelIcon, Plant01Icon, PrismIcon, RainDropIcon, Rocket01Icon, SatelliteIcon, SchoolIcon, Search01Icon, Settings01Icon,
  Shield01Icon, SmartPhone01Icon, SnowflakeIcon, SolarPanel01Icon, SquareLock02Icon, StarIcon, StoneIcon, Store01Icon, Sun01Icon, Telescope01Icon, TestTube01Icon, ThermometerIcon, Train01Icon, TransactionIcon, Tree01Icon,
  UserIcon, UserMultipleIcon, WaterEnergyIcon, WaveIcon, WheatIcon, WindTurbineIcon,
} from "@hugeicons/core-free-icons";

type Icon = typeof Sun01Icon;

/** What a name with several words means. These come first: a power plant is no plant. */
const PHRASES: [RegExp, Icon][] = [
  [/\bsolar (park|plant|panel|farm|power|energy)/, SolarPanel01Icon], [/\bwind (park|plant|farm|power|energy|turbine)|\bturbine/, WindTurbineIcon], [/\bnuclear (power|plant|reactor)/, NuclearPowerIcon],
  [/\bhydro|\bdams?\b|water power/, WaterEnergyIcon], [/power (plant|station)|generation|generator|thermal|\bplants? \(|\bcoal/, Factory01Icon], [/\b(power|state|national|electric\w*) grid|^grid\b(?! of)|transmission|substation|power line/, ElectricTower01Icon],
  [/\b(petrol|crude|oil|diesel)\b/, OilBarrelIcon], [/forecast|demand|\bgrowth|\btrend|statistic|frequency/, AnalyticsUpIcon], [/schedul|\bplan\b|calendar|\bdate\b/, Calendar03Icon], [/transfer|exchange|payment|settle/, TransactionIcon],
  [/\bbanks?\b|\brbi\b/, BankIcon], [/certificate|licen[cs]e/, Certificate01Icon], [/\bacts?\b|\blaws?\b|court|justice/, JusticeScale01Icon], [/hospital|clinic/, HospitalIcon], [/school|university|college/, SchoolIcon],
  [/\bliver\b/, LiverIcon], [/kidney/, KidneysIcon], [/\bmilk\b/, MilkBottleIcon], [/protect|\bsafe\b|immun|defen[cs]e/, Shield01Icon], [/\brain|precipitation/, RainDropIcon], [/\b(ai|neural network|language model)\b/, AiBrain01Icon],
];

const ICONS: Record<string, Icon> = {
  sun: Sun01Icon, moon: Moon02Icon, rain: CloudIcon, lightning: FlashIcon, star: StarIcon, leaf: Leaf01Icon, tree: Tree01Icon, seedling: Plant01Icon, flower: FlowerIcon, wheat: WheatIcon, drop: DropletIcon, wave: WaveIcon,
  mountain: MountainIcon, fire: FireIcon, earth: EarthIcon, wind: FastWindIcon, rock: StoneIcon, snowflake: SnowflakeIcon, river: WaveIcon, eye: EyeIcon, ear: EarIcon, brain: AiBrain01Icon, heart: HeartIcon, lungs: LungsIcon,
  bone: Bone01Icon, person: UserIcon, people: UserMultipleIcon, tooth: DentalToothIcon, cell: CellsIcon, dna: DnaIcon, bacteria: BacteriaIcon, virus: BacteriaIcon, egg: EggIcon, fish: FishIcon, bird: BirdIcon, bee: Bug01Icon,
  battery: BatteryFullIcon, bulb: BulbIcon, magnet: Magnet01Icon, gear: Settings01Icon, atom: AtomIcon, flask: Chemistry01Icon, testtube: TestTube01Icon, thermometer: ThermometerIcon, microscope: MicroscopeIcon,
  telescope: Telescope01Icon, lens: Search01Icon, prism: PrismIcon, rocket: Rocket01Icon, satellite: SatelliteIcon, computer: ComputerIcon, phone: SmartPhone01Icon, tower: ElectricTower01Icon, coins: Coins01Icon,
  notes: Money01Icon, bank: BankIcon, factory: Factory01Icon, house: Home01Icon, shop: Store01Icon, crown: CrownIcon, scales: JusticeScale01Icon, book: Book02Icon, scroll: Certificate01Icon, map: MapsIcon, key: Key01Icon,
  lock: SquareLock02Icon, clock: Clock01Icon, bread: BreadIcon, train: Train01Icon, ship: CargoShipIcon, bicycle: Bicycle01Icon,
};

function iconOf(part: { id: string; text: string }): Icon | null {
  // The short names are English in every language, so they help where the words on the board are not.
  const words = `${part.text} ${part.id.replace(/_/g, " ")}`.toLowerCase();
  return PHRASES.find(([r]) => r.test(words))?.[1] ?? ICONS[doodleOf(/\byou\b/i.test(part.text) ? { ...part, text: part.text.replace(/\byou\b/gi, "") } : part) ?? ""] ?? null;
}

const NS = "http://www.w3.org/2000/svg";
const R = 15;

/** Small signs at the corners of the things in a diagram, where there surely is one that fits. */
export function addBadges(el: SVGSVGElement, parts: { id: string; text: string }[]) {
  const used = new Set<Icon>();
  for (const p of parts) {
    const icon = iconOf(p);
    const g = el.querySelector<SVGGElement>(`.nodes [data-id="${CSS.escape(p.id)}"]`);
    const shape = g?.firstElementChild as SVGGraphicsElement | null;
    // The corner of a circle or of a diamond is far from its line. And one sign for two things explains neither.
    if (!icon || !g || !shape || used.has(icon) || /circle|polygon|ellipse/i.test(shape.tagName)) continue;
    used.add(icon);
    const box = shape.getBBox();
    const move = /translate\(\s*([-\d.]+)[\s,]+([-\d.]+)/.exec(shape.getAttribute("transform") ?? "");
    const badge = document.createElementNS(NS, "g");
    badge.setAttribute("class", "badge");
    badge.setAttribute("transform", `translate(${box.x + Number(move?.[1] ?? 0) + 1},${box.y + Number(move?.[2] ?? 0) + 1})`);
    const disc = document.createElementNS(NS, "circle");
    disc.setAttribute("r", String(R));
    // Written into the elements, because the rules of mermaid for a thing would win.
    disc.setAttribute("style", "fill:var(--ground);stroke:var(--_nb,var(--mermaid-nodeBorder));stroke-width:1.5px");
    const sign = document.createElementNS(NS, "g");
    sign.setAttribute("transform", "translate(-9.5,-9.5) scale(.79)");
    for (const [tag, attrs] of icon) {
      const line = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) if (/^(d|cx|cy|r|x|y|x1|x2|y1|y2|rx|ry|width|height|points)$/.test(k)) line.setAttribute(k, String(v));
      line.setAttribute("style", "fill:none;stroke:var(--_nb,var(--mermaid-nodeBorder));stroke-width:1.8px;stroke-linecap:round;stroke-linejoin:round");
      sign.append(line);
    }
    badge.append(disc, sign);
    g.append(badge);
  }
}
