import {readCsv} from '../../src/ingestion/csv.js';
import {ingestionConfig} from '../../src/ingestion/config.js';
import {hash} from '../../src/analysis/util.js';
export function convertPublicReviews(buffer,{textColumn,idColumn,limit=1000}={}){
  if(!Number.isInteger(limit)||limit<1||limit>1000)throw Error('Public import limit must be between 1 and 1000');
  const parsed=readCsv(buffer,ingestionConfig({}));
  const column=name=>{const index=parsed.headers.indexOf(name);if(index<0)throw Error(`Missing mapped column: ${name}`);return index;};
  if(!textColumn)throw Error('A text column is required');
  const textIndex=column(textColumn),idIndex=idColumn?column(idColumn):null,selected=parsed.rows.slice(0,limit),ids=new Set();
  const rows=selected.map((row,index)=>{
    const id=idIndex===null?`public-${String(index+1).padStart(4,'0')}`:row[idIndex].trim();
    if(!id||ids.has(id))throw Error(`Missing or duplicate respondent ID at source record ${index+2}`);ids.add(id);
    const text=row[textIndex];if(!text.trim())throw Error(`Missing review text at source record ${index+2}`);
    return[id,'','','','','',text];
  });
  const headers=['respondent_id','birth_year','region','rating','likes','dislikes','text'];
  const csv=[headers,...rows].map(row=>row.map(value=>`"${value.replaceAll('"','""')}"`).join(',')).join('\r\n')+'\r\n';
  return {csv,report:{mode:'PUBLIC-CSV-CONVERSION-NOT-EVALUATION',sourceHash:hash(buffer.toString('utf8')),inputRows:parsed.rows.length,outputRows:rows.length,limit,truncated:parsed.rows.length>limit,
    mapping:{respondent_id:idColumn||'generated stable source-row ID',text:textColumn,birth_year:'missing; Unknown generation',region:'missing',rating:'missing',likes:'missing',dislikes:'missing'},
    note:'First rows in source order; no random sampling, planted labels, sentiment conversion or inferred demographics. App ingestion still validates the converted file.'}};
}
