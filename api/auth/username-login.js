const URL=(process.env.SUPABASE_URL||'').replace(/\/+$/,'');
const ANON=process.env.SUPABASE_ANON_KEY||'';
const SERVICE=process.env.SUPABASE_SERVICE_ROLE_KEY||'';
module.exports=async function(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({message:'Method not allowed.'});
  if(!URL||!ANON||!SERVICE)return res.status(500).json({message:'Konfigurasi autentikasi server belum lengkap.'});
  const username=String(req.body?.username||'').trim().toLowerCase(),password=String(req.body?.password||'');
  if(!/^[a-z0-9_]{3,24}$/.test(username)||!password)return res.status(400).json({message:'Username atau password tidak valid.'});
  try{
    const lookup=await fetch(`${URL}/rest/v1/auth_username_lookup?username=eq.${encodeURIComponent(username)}&select=email&limit=1`,{headers:{apikey:SERVICE,Authorization:`Bearer ${SERVICE}`}});
    if(!lookup.ok)throw new Error('Tidak dapat memeriksa akun. Pastikan SQL migrasi autentikasi sudah dijalankan.');
    const rows=await lookup.json();if(!rows.length)return res.status(401).json({message:'Username atau password salah.'});
    const login=await fetch(`${URL}/auth/v1/token?grant_type=password`,{method:'POST',headers:{apikey:ANON,'Content-Type':'application/json'},body:JSON.stringify({email:rows[0].email,password})});
    const data=await login.json().catch(()=>({}));if(!login.ok)return res.status(401).json({message:'Username atau password salah. Pastikan email sudah diverifikasi.'});
    return res.status(200).json({access_token:data.access_token,refresh_token:data.refresh_token});
  }catch(e){return res.status(500).json({message:e.message||'Login gagal.'})}
};
