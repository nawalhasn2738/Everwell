import {ingestionConfig} from '../../src/ingestion/config.js';
import {convertPublicReviews} from './public-review-import.js';
import {hash} from '../../src/analysis/util.js';
export const syntheticPublicQuestionnaire={synthetic:true,companyProfile:'SYNTHETIC evaluation context: consumer product reviews; no real company facts supplied.',goals:'SYNTHETIC evaluation goal: summarize review feedback without demographic assumptions.'};
export function convertUciAmazon(buffer,{expectedRows=1000}={}){
  if(!Buffer.isBuffer(buffer)||!buffer.length||buffer.length>ingestionConfig({}).maxFileBytes)throw Error('UCI input must be a nonempty file within ingestion size limits');
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);}catch{throw Error('UCI input must be UTF-8');}
  const lines=text.replace(/^\uFEFF/u,'').split(/\r?\n/u);if(lines.at(-1)==='')lines.pop();
  if(lines.length!==expectedRows)throw Error(`Expected exactly ${expectedRows} UCI rows; no silent truncation`);
  const truth=lines.map((line,index)=>{
    const fields=line.split('\t');if(fields.length!==2||!fields[0].trim()||! /^[01]$/.test(fields[1]))throw Error(`Invalid two-column sentence/tab/binary-label row ${index+1}`);
    return{respondentId:`uci-amazon-${String(index+1).padStart(4,'0')}`,text:fields[0],label:Number(fields[1]),sentiment:fields[1]==='1'?'positive':'negative'};
  });
  const quote=value=>'"'+value.replaceAll('"','""')+'"';
  const csv='id,review\r\n'+truth.map(r=>quote(r.respondentId)+','+quote(r.text)).join('\r\n')+'\r\n';
  const converted=convertPublicReviews(Buffer.from(csv),{textColumn:'review',idColumn:'id',limit:1000});
  return{csv:converted.csv,truth,report:{...converted.report,mode:'UCI-AMAZON-TSV-CONVERSION-NOT-LIVE-EVALUATION',sourceHash:hash(buffer.toString('utf8')),sourceFormat:'sentence<TAB>binary_label, no header',inputRows:lines.length,outputRows:truth.length,truncated:false,
    generatedRespondentIds:true,idRule:'uci-amazon- plus one-based zero-padded source row number',mapping:{...converted.report.mapping,respondent_id:'generated from original TSV row number'},labels:'Original 0/1 labels retained separately; never included in model input.',questionnaire:syntheticPublicQuestionnaire,
    attribution:'Kotzias, D. (2015). Sentiment Labelled Sentences. UCI Machine Learning Repository. DOI:10.24432/C57604. CC BY 4.0.',limitations:['Short sentences selected for clear positive/negative polarity.','Binary labels; no neutral truth class.','No demographics; no generation inference or theme precision/recall.']}};
}
