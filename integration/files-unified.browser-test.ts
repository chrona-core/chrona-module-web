import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createRegistrationTest } from '../registration-test';
import { webAssets } from '../web-assets';
import { shareVendorImports } from '../page-resources';

// Run with Bun and a local Chrome. No running installation or user documents are involved.
const web = join(import.meta.dir, '..');
const files = await createRegistrationTest(join(web,'../chrona-module-files/index.ts'));
const assets = webAssets(web);
await files.activate();
const main = (await files.pages.list(true)).find(page=>page.id==='main')!;
const bundle = (await files.pages.get('files','main'))!;
const vendors = bundle.vendorJavascript!;
const hashes = Object.fromEntries(Object.entries(vendors).map(([k,v])=>[k,new Bun.CryptoHasher('sha256').update(v).digest('hex')]));
const script = (body:string)=>new Response(shareVendorImports(body,hashes),{headers:{'content-type':'text/javascript'}});
const entries = [{...main,module:'csv',id:'custom',title:'CSV custom',hasVendorJavascript:false,hasStyle:false,surface:'inline',match:{slot:'files.open',extensions:['.md'],modes:['preview']}}];
const server=Bun.serve({hostname:'127.0.0.1',port:0,async fetch(req){
  const {pathname:path,searchParams:params}=new URL(req.url);
  if(path==='/api/web/bootstrap')return Response.json({authenticated:true,authStatus:{authenticated:true,passwordSet:true},pages:[main],modules:[]});
  if(path==='/api/web/pages')return Response.json(params.get('surface')==='inline'?entries:[main]);
  if(path==='/api/web/file-roots')return Response.json([{providerId:'node',path:'/demo',host:'test',binding:'node-one',project:'Atlas project'}]);
  if(path==='/api/web/file-preview'){
    const input=await req.json();
    if(input.action==='list')return Response.json({currentPath:'/demo',parentPath:null,entries:[{name:'data.csv',path:'/demo/data.csv',kind:'file'}],truncated:false});
    return Response.json(input.path==='/demo'?{name:'demo',path:'/demo',kind:'directory'}:{name:'data.csv',path:'/demo/data.csv',kind:'text',url:'/fixture.csv'});
  }
  if(path==='/fixture.csv')return new Response('name,count\n"Ada, Jane",42\nBob,7');
  if(path==='/api/web/events')return new Response(': ready\n\n',{headers:{'content-type':'text/event-stream'}});
  if(path==='/api/web/call'){
    const {target,args}=await req.json();
    const {'request-key':_,...input}=args;
    return Response.json(await files.callTool(target.split('.')[1],input));
  }
  if(path.includes('/csv/custom/') && path.endsWith('/source'))return script('import {useModuleHost} from "@chrona/web-ui"; export default function CSV(){return "Custom: "+useModuleHost().props.input.name}');
  if(path.endsWith('/source'))return script(bundle.javascript);
  if(path.endsWith('/style'))return new Response(`@layer module-custom { @scope ([data-chrona-app="files"]) { ${bundle.vendorCss} ${bundle.css} } }`,{headers:{'content-type':'text/css'}});
  if(path.includes('/page-vendors/'))return script(vendors[path.split('/').pop()!]!);
  if(path.endsWith('/file'))return new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ZsAAAAASUVORK5CYII=','base64'),{headers:{'content-type':'image/png'}});
  return assets(req);
}});
const browser=await chromium.launch({executablePath:process.env.CHRONA_TEST_CHROME});
try {
  await files.callTool('write',{path:'docs/sample.md',content:'# ATLAS\n\n![overview](overview.png)'});
  await files.callTool('write',{path:'docs/second.txt',content:'Second document'});
  const page=await browser.newPage();page.setDefaultTimeout(5000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200));});
  await page.goto(String(server.url));
  try {
    for(const lang of ['en','zh-CN'])for(const theme of ['dark','light'])for(const [width,height] of [[1440,900],[1024,768],[390,844]] as const){
      await page.setViewportSize({width,height});
      await page.evaluate(lang=>localStorage.setItem('chrona.web.language',lang),lang);
      await page.emulateMedia({colorScheme:theme as 'light'|'dark'});
      await page.goto(`${server.url}p/files/main/docs?file=sample.md&theme=${theme}`);
      await page.locator('img[alt="overview"]').waitFor();
      assert(await page.locator('img[alt="overview"]').evaluate((el:HTMLImageElement)=>el.naturalWidth>0));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const button=(name:string)=>page.getByRole('button',{name,exact:true});
      const zh=lang==='zh-CN';
      if(width===1440 && theme==='dark' && !zh){
        await page.locator('img[alt="overview"]').click();
        await page.locator('[role="dialog"] .ofv-image-stage').waitFor();
        await page.keyboard.press('Escape');
        await page.getByRole('combobox',{name:'Open with'}).click();
        await page.getByRole('option',{name:/CSV custom/}).click();
        await page.getByText('Custom: sample.md').waitFor();
        await button('Set default').click();await page.reload();await page.getByText('Custom: sample.md').waitFor();await button('Reset default').click();
      }
      await button(zh?'编辑':'Edit').click();
      const editor=page.locator('.cm-content');await editor.waitFor();
      await editor.click();await page.keyboard.press('Control+End');await page.keyboard.type(' ok');
      if(width===1440 && !zh && theme==='dark'){
        await page.locator('.files-directory').getByText('second.txt',{exact:true}).click();
        await page.locator('.files-tabs').getByText('second.txt').click();
        await button('Close docs/sample.md').click();
        await page.getByRole('alertdialog').waitFor();await page.keyboard.press('Escape');
        await page.locator('.files-tabs').getByText(/sample.md/).click();
        await editor.waitFor();assert((await editor.innerText()).endsWith(' ok'));
      }
      await button(zh?'对比修改':'Diff').click();await page.locator('.cm-changedLine').first().waitFor();
      await button(zh?'分屏预览':'Split preview').click();await page.locator('.files-edit img').waitFor();
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await button(zh?'保存':'Save').click();await page.locator('.cm-editor').waitFor({state:'detached'});
      assert((await files.callTool('read',{path:'docs/sample.md'}) as {content:string}).content.endsWith(' ok'));
      console.log('[FILES-101..104]',lang,theme,width);
    }
    // [FILES-107] Exercise project navigation independently of the library editor.
    await page.setViewportSize({width:1440,height:900});
    await page.getByRole('button',{name:'项目、工作区与最近打开'}).click();
    await page.getByText('Atlas project',{exact:true}).click();
    await page.locator('.files-tree-row').getByText('data.csv').click();
    await page.getByRole('cell',{name:'Ada, Jane'}).waitFor();
    await page.getByRole('searchbox',{name:'筛选表格'}).fill('Bob');
    assert.equal(await page.getByRole('cell',{name:'Ada, Jane'}).count(),0);
    await page.getByRole('cell',{name:'Bob'}).waitFor();
    await page.getByRole('button',{name:'返回文档库'}).click();
    await page.getByRole('button',{name:'新建文件夹'}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('textbox').fill('project-notes');
    await dialog.getByRole('button',{name:'保存'}).click();
    await page.getByText('project-notes',{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
  }catch(e){console.error(errors, (await page.locator('body').innerText()).slice(-480));throw e;}
}finally{await browser.close();server.stop(true);await files.close();}
