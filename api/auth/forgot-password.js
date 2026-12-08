const URL=(process.env.SUPABASE_URL||'').replace(/\/+$/,'');
const ANON=process.env.SUPABASE_ANON_KEY||'';
const SERVICE=process.env.SUPABASE_SERVICE_ROLE_KEY||'';
module.exports=async function(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({message:'Method not allowed.'});
  if(!URL||!ANON||!SERVICE)return res.status(500).json({message:'Konfigurasi autentikasi server belum lengkap.'});
  const username=String(req.body?.username||'').trim().toLowerCase();
  if(!/^[a-z0-9_]{3,24}$/.test(username))return res.status(400).json({message:'Username tidak valid.'});
  try{
    const lookup=await fetch(`${URL}/rest/v1/auth_username_lookup?username=eq.${encodeURIComponent(username)}&select=email&limit=1`,{headers:{apikey:SERVICE,Authorization:`Bearer ${SERVICE}`}});
    if(!lookup.ok)throw new Error('Tidak dapat memproses pemulihan akun.');
    const rows=await lookup.json();
    if(rows.length){const redirectTo=String(req.body?.redirectTo||'');const allowed=redirectTo.startsWith('https://')||redirectTo.startsWith('http://localhost');const recoverUrl=new URL(`${URL}/auth/v1/recover`);if(allowed)recoverUrl.searchParams.set('redirect_to',redirectTo);const recover=await fetch(recoverUrl.toString(),{method:'POST',headers:{apikey:ANON,'Content-Type':'application/json'},body:JSON.stringify({email:rows[0].email})});if(!recover.ok){const data=await recover.json().catch(()=>({}));throw new Error(data.msg||data.message||'Email pemulihan gagal dikirim.')}}
    return res.status(200).json({ok:true});
  }catch(e){return res.status(500).json({message:e.message||'Pemulihan gagal.'})}
};
