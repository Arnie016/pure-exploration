export type SupportConfig = { available:boolean; checkoutUrl:string|null; currency:'usd'|'sgd' };

export function supportConfig(link:unknown, currency:unknown):SupportConfig {
 const code = currency === 'sgd' ? 'sgd' : 'usd';
 if(typeof link !== 'string' || (currency !== 'usd' && currency !== 'sgd')) return {available:false,checkoutUrl:null,currency:code};
 try {
  const url = new URL(link);
  if(url.protocol !== 'https:' || url.hostname !== 'buy.stripe.com' || url.port || url.username || url.password || url.search || url.hash || !/^\/[A-Za-z0-9_]+$/.test(url.pathname)) throw new Error('Unsupported checkout');
  return {available:true,checkoutUrl:url.href,currency:code};
 } catch { return {available:false,checkoutUrl:null,currency:code}; }
}
