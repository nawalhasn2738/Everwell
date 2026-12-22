export const protectedWrites=[
  ['POST','/documents'],['POST','/jobs'],['POST','/surveys'],['POST','/surveys/{survey}/mapping'],
  ['POST','/surveys/direct'],['POST','/surveys/direct/{survey}/complete'],
  ['POST','/analyses'],['POST','/analyses/{analysis}/retry'],['POST','/analyses/{analysis}/recommendations'],
  ['POST','/recommendations/{recommendation}/retry'],['POST','/questionnaire'],['PUT','/questionnaire']
];
export const scopedReads=[
  ['/surveys/{survey}/mapping','survey'],['/surveys/{survey}/validation','survey'],
  ['/analyses/{analysis}','analysis'],['/analyses/{analysis}/status','analysis'],['/analyses/{analysis}/results','analysis'],
  ['/analyses/{analysis}/verbatims','analysis'],['/analyses/{analysis}/export?format=json','analysis'],['/analyses/{analysis}/export?format=csv','analysis'],
  ['/recommendations/{recommendation}','recommendation'],['/recommendations/{recommendation}/status','recommendation']
];
export function abusePlan(){
  const rows=[];
  for(const company of ['everwell-demo','second-demo']){
    for(const role of ['admin','analyst','viewer'])rows.push({id:`login:${company}:${role}`,company,role,kind:'login',expected:'302 to / with authenticated session'});
    for(const [method,path]of protectedWrites){
      rows.push({id:`viewer:${company}:${method}:${path}`,company,role:'viewer',kind:'viewer-write',method,path,expected:403});
      for(const csrf of ['missing','wrong'])rows.push({id:`csrf:${company}:${csrf}:${method}:${path}`,company,role:'admin',kind:'csrf',csrf,method,path,expected:403});
    }
    for(const [path,entity]of scopedReads)rows.push({id:`tenant:${company}:${path}`,company,role:'admin',kind:'tenant-read',path,entity,expected:'own 200; foreign 404, no foreign data or attachment'});
    for(const [method,path]of protectedWrites.filter(([,p])=>p.includes('{')||p==='/analyses'))rows.push({id:`tenant-write:${company}:${path}`,company,role:'admin',kind:'tenant-write',method,path,expected:404});
    rows.push({id:`response-filter:${company}`,company,role:'admin',kind:'response-filter',expected:400});
    rows.push({id:`oversized:${company}`,company,role:'admin',kind:'upload-large',expected:413});
    rows.push({id:`malformed:${company}`,company,role:'admin',kind:'upload-malformed',expected:400});
    rows.push({id:`logout:${company}`,company,role:'viewer',kind:'logout',expected:'302 /login; old session denied'});
  }
  for(const path of ['/', '/questionnaire','/surveys','/analyses','/jobs','/admin/users',...scopedReads.map(([p])=>p)])rows.push({id:'anonymous:'+path,kind:'anonymous',path,expected:'302 /login'});
  for(const [method,path]of protectedWrites)rows.push({id:`anonymous-write:${method}:${path}`,kind:'anonymous-write',method,path,expected:'302 /login with valid anonymous CSRF'});
  rows.push({id:'expiry:idle',kind:'expiry',expiry:'idle',expected:'302 /login after expiry of this test-owned persisted session'});
  rows.push({id:'expiry:absolute',kind:'expiry',expiry:'absolute',expected:'302 /login after 12h authenticatedAt cutoff in this test-owned session'});
  return rows;
}
