import {connect} from '../backend/os/db.js';
import {keyFrom} from '../backend/os/security.js';
import {ROLES,scoped} from '../backend/os/domain.js';
process.umask(0o077);
const [tenant,project,username,role='KTS Admin',region='All']=process.argv.slice(2);
if(![tenant,project,username,region].every(x=>/^[A-Za-z0-9_-]{2,48}$/.test(x||''))||!ROLES.includes(role)||(scoped({role})?region==='All':region!=='All'))throw Error('Usage: npm run bootstrap -- tenant project username "KTS Admin" All');
const db=connect(process.env.OS_DATABASE||'shelfforce-os.sqlite',keyFrom(process.env.OS_KEY_HEX));
try{const code=db.tx(()=>{db.run('INSERT OR IGNORE INTO projects VALUES(?,?,?)',tenant,project,project);if(db.get('SELECT id FROM users WHERE tenant=? AND username=?',tenant,username))throw Error('Existing account');db.run('DELETE FROM invites WHERE tenant=? AND username=?',tenant,username);return db.invite({id:'local-operator',tenant,project},{username,role,region});});console.log('One-time activation code (expires in 24h; deliver privately): '+code);}finally{db.close();}
