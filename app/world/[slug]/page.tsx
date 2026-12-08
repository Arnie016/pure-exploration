import {notFound} from 'next/navigation';
import {projects} from '../../projects';
import ExternalWorld from '../external-world';
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const p=projects.find(x=>x.id===slug);if(!p)return {};return {title:`${p.title} · Pure Exploration`,description:p.subtitle,alternates:{canonical:`/world/${p.id}`},openGraph:{title:p.title,description:p.subtitle,images:p.image?[{url:p.image}]:undefined,type:'website'},twitter:{card:'summary_large_image',title:p.title,description:p.subtitle,images:p.image?[p.image]:undefined}};}
export default async function WorldPage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;const project=projects.find(p=>p.id===slug&&p.url&&(!p.url.startsWith('/')||p.embed==='frame'));
 if(!project)notFound();
 return <ExternalWorld project={project}/>;
}
