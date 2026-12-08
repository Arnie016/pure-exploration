'use client';
import {PortalDirectory} from '../components/portal-directory';
import {usePulse} from '../activity';
import '../components/landing.css';
export default function WorldsPage(){const {pulse,favorite}=usePulse('garden');return <main className="worlds-page"><PortalDirectory current="worlds" pulse={pulse} onFavorite={id=>{void favorite(id).catch(()=>{});}} initialView="shelves" onClose={()=>location.assign('/')}/></main>;}
