// One drawn symbol per project, so every node on the tree map reads at a glance instead of as a blurred cover thumbnail.
// Each id has its own glyph; nothing in this list is shared between two projects.
import type {LucideIcon} from 'lucide-react';
import{Frame,BookOpen,Martini,HandFist,Flag,Biohazard,Infinity as Loop,Atom,Cpu,Mountain,Shell,Target,Sun,Eye,RadioTower,Waves,Telescope,PlaneTakeoff,CloudLightning,Building2,Wind,TreePine,Swords,Anchor,Microscope,Drama,Plane,Gauge,Eclipse,FlaskConical,Skull,TreeDeciduous,Dog,Ship,Flame,Landmark,Cloud,Library,Shovel,Ghost,Package,Castle,Zap,Sprout,Sword,Bird,TrafficCone,Goal,AudioWaveform,Palette,Watch,Sparkles,Sigma,Scale,CircleDashed,Satellite,ScrollText,Dna,BookMarked,LayoutGrid,FileCode,Vault,Bot,Wrench,Coins,Wallet,Box,Users,GraduationCap,Images,Pickaxe,Brain,Heart,Activity,Megaphone,BookCopy,Network,Rocket,Star,Fish,Gavel,Gem,MoonStar,Compass}from'lucide-react';
export const projectIcons:Record<string,LucideIcon>={
 // Worlds
 'ways-of-seeing':Frame,'field-garden':BookOpen,'last-call':Martini,'apex-aura':HandFist,'arcade-golf':Flag,'hollow-bloom':Biohazard,
 'orbital-chaos':Loop,'neutrino':Atom,'gpu-training':Cpu,'plate-engine':Mountain,'coral-memory':Shell,'particle-chamber':Target,
 'spacetime':Sun,'attention-observatory':Eye,'radio-sky':RadioTower,'gravity-waves':Waves,'telescope':Telescope,'airport':PlaneTakeoff,
 'lightning':CloudLightning,'skyline':Building2,'galevein':Wind,'aeolith':TreePine,'universe-clash':Swords,'tides':Anchor,
 'edge-universe':Microscope,'poe':Drama,'fable-flight':Plane,'rushwing':Gauge,'invisible-mass':Eclipse,'reaction-garden':FlaskConical,
 // Genex arcade
 'genex-black-flag':Skull,'genex-canopy-forest-swing':TreeDeciduous,'genex-courage-cowardly-dog-horror':Dog,'genex-dead-circuit':Ship,
 'genex-desolation-of-smaug':Flame,'genex-echoes-of-the-indus':Landmark,'genex-epic-game':Cloud,'genex-fun-escape-game':Library,
 'genex-graveyard-inspired-manager-horror-game':Shovel,'genex-haunted-mansion-riddle':Ghost,'genex-jetstream-world-courier':Package,
 'genex-make-an-episkylnes-and-clashc-of-clans':Castle,'genex-make-cyberpunk-2077':Zap,'genex-plant-vs-xombies':Sprout,
 'genex-rift-veyra-run':Sword,'genex-rubber-duck-terraria':Bird,'genex-astrocade-red-light-green-light-fun':TrafficCone,
 'genex-astrocade-vool-soccer-super-strikers':Goal,
 // Textbook chapters
 'morse':AudioWaveform,'alien-art':Palette,'ben10':Watch,'particles':Sparkles,
 // Workshop repositories
 'open-math-lab':Sigma,'alignment-lab':Scale,'dark-sector':CircleDashed,'merlion-cansat':Satellite,'vesuvius':ScrollText,'cafa6':Dna,
 'fable-mythos':BookMarked,'fable5-goals':Star,'iconbar':LayoutGrid,'prompt-templates':FileCode,'prompt-vault':Vault,'claude-agent-playbook':Bot,
 'universal-modder-mac':Wrench,'tokenbar':Coins,'spendcap':Wallet,'framecrawler-blender':Box,'discord-agent-army':Users,
 'education-studio':GraduationCap,'image-atlas':Images,'minecraft-server-studio':Pickaxe,'stroke-visionos':Brain,'heart-field':Heart,
 'rehab-flowmatch':Activity,'muster':Megaphone,'courseshelf':BookCopy,'nerveloop':Network,'rocket-agent-lab':Rocket,'northstar':Compass,
 'framecrawler-tinyfish':Fish,'clause-council':Gavel,'gemma4good':Gem,'artemis-tracker':MoonStar,
};
export const projectIcon=(id:string):LucideIcon=>projectIcons[id]||Sparkles;
/** The icon as a standalone SVG string, for drawing onto canvas textures (3D banners, signposts). */
export function projectIconSvg(id:string,color:string,stroke=1.6){
 const Icon=projectIcon(id) as unknown as {render?:(props:object,ref:null)=>{props?:{icon?:{node?:[string,Record<string,string>][]}}}};
 const node=Icon.render?.({},null)?.props?.icon?.node||[];
 const body=node.map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).filter(([k])=>k!=='key').map(([k,v])=>`${k}="${String(v).replace(/"/g,'&quot;')}"`).join(' ')}/>`).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
