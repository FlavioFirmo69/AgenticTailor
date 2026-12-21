import fs from 'node:fs';
import path from 'node:path';
const src=JSON.parse(fs.readFileSync('package-lock.json','utf8')).packages;
const root={name:'agentic-tailor-windows',version:'0.1.19',dependencies:{pg:src['node_modules/pg'].version,sharp:src['node_modules/sharp'].version}};
const packages={'':root},queue=new Set(Object.keys(root.dependencies));
for(const name of queue){
 const key='node_modules/'+name,pkg=src[key];
 if(!pkg?.integrity||!pkg.resolved.startsWith('https://registry.npmjs.org/'))throw Error(key);
 packages[key]=pkg;
 for(const dep of Object.keys({...pkg.dependencies,...pkg.optionalDependencies})){
  if(dep.startsWith('@img/sharp-')&&dep!=='@img/sharp-win32-x64')continue;
  queue.add(dep);
 }
}
for(const [file,data] of Object.entries({'package.json':root,'package-lock.json':{name:root.name,version:root.version,lockfileVersion:3,requires:true,packages}}))
 fs.writeFileSync(path.join(process.argv[2],file),JSON.stringify(data,null,2));
