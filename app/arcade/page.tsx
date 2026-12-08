import type {Metadata} from 'next';
import ArcadeLibrary from './library';
export const metadata:Metadata={title:'Arcade · Pure Exploration',description:'Browse original games, preview a world, and jump straight into play.'};
export default function ArcadePage(){return <ArcadeLibrary/>;}
