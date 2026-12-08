'use client';
import {Billboard} from '../components/landing';
import {PortalDirectory} from '../components/portal-directory';
import {SupportPill} from '../components/support-pill';
import {usePulse} from '../activity';
import '../components/landing.css';
export default function WorldsPage(){const {pulse,favorite}=usePulse('garden');return <main className="worlds-page"><PortalDirectory current="worlds" pulse={pulse} onFavorite={id=>{void favorite(id).catch(()=>{});}} initialView="shelves" closeLabel="Home" hero={<Billboard compact/>} onClose={()=>location.assign('/')}/><SupportPill always/></main>;}
