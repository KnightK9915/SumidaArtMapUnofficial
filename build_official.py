"""Reconcile the official index by URL; preserve curated individual-work entries."""
import json,re,unicodedata,html
from urllib.parse import quote
from pathlib import Path
from collections import Counter

def dates(raw):
    matches=list(re.finditer(r'(?:(20\d\d)[.年])?(\d{1,2})[.月](\d{1,2})',raw))
    out=[];year=2026;lastmonth=0
    for m in matches:
        month=int(m[2])
        if m[1]:year=int(m[1])
        elif lastmonth>=10 and month<=2:year+=1
        out.append(f'{year:04}-{month:02}-{int(m[3]):02}');lastmonth=month
    ranges=[];i=0
    while i<len(out):
        if i+1<len(out) and re.search(r'[-～〜–]',raw[matches[i].end():matches[i+1].start()]):
            ranges.append([out[i],out[i+1]]);i+=2
        else:ranges.append([out[i],out[i]]);i+=1
    return ranges

def extend(V,W):
    catalog=json.loads(Path('official_catalog.json').read_text(encoding='utf-8'))
    norm=lambda s:re.sub(r'[\s（）()・®]', '',unicodedata.normalize('NFKC',s))
    names={norm(v['name']):k for k,v in V.items()}
    coverage=[];added=[]
    for c in catalog:
        matched=[w for w in W if w['source']==c['url'] or w['code'] in c['codes']]
        b=c['basic'];pid=c['url'].strip('/').split('/')[-1]
        if not matched:
            vids=[]
            for j,m in enumerate(c['maps']):
                n=m['name'];key=norm(n)
                vid=names.get(key)
                if not vid:
                    # Match a known building only when the complete name is identical.
                    vid='official-'+pid+'-'+str(j+1)
                    V[vid]=dict(id=vid,name=n,address='詳細な住所・入口は公式ページと外部地図を確認',lat=m['lat'],lon=m['lon'],area='公式追加会場',position='公式埋込地図の中心に基づく概略位置' if m['lat'] else '位置未確定',note='複数会場の企画は会場ごとの日程を公式ページで確認。')
                    names[key]=vid
                vids.append(vid)
            if pid=='3994':c['venue']='各児童館・コミュニティ会館（施設ごとの実施内容は公式案内へ）'
            if not vids:
                vid='official-'+pid+'-unknown';vids=[vid]
                V[vid]=dict(id=vid,name=c['venue'] or b.get('会場') or b.get('場所') or '会場・集合場所は公式案内で確認',address='公式ページで確認',lat=None,lon=None,area='会場未確定・広域',position='位置未確定',note='運行路線・広域開催・オンライン企画は単一のピンに置き換えていません。')
            rs=dates(c['date']);start=min((r[0] for r in rs),default=None);end=max((r[1] for r in rs),default=None)
            schedule=b.get('日時') or c['date']
            w=dict(id='official-'+pid,code=c['category'],title=c['title'],artist=c['artist'] or b.get('主催',''),venues=list(dict.fromkeys(vids)),source=c['url'],start=start,end=end,hours=None,closed=[],genre='関連企画',summary='',pick=0,memo='',checked='2026-12-09',fee=b.get('参加費',b.get('料金','')),officialSchedule=schedule,note='公式日程：'+schedule,category=c['category'])
            if rs:w['ranges']=rs
            if rs and all(a==z for a,z in rs):w['dates']=[a for a,z in rs]
            if not rs or any(x in c['date']+schedule for x in ['断続','複数回','11回','定休日は各施設','月から12月']):w['scheduleUnknown']=True
            # Only unambiguous event intervals; no opening hours inferred from a building.
            intervals=re.findall(r'(\d{1,2}[:：]\d{2})\s*[〜～–－-]\s*(\d{1,2}[:：]\d{2})',schedule)
            if len(intervals)==1 and len(rs)==1 and rs[0][0]==rs[0][1]:w['hours']=[x.replace('：',':').zfill(5) for x in intervals[0]]
            if pid=='7937':
                w['hours']=['22:00','24:00']
                v=V[vids[0]];v.update(address='墨田区押上1-1-2',lat=35.710063,lon=139.8107,position='東京スカイツリーの代表位置',note='屋外からのライティング鑑賞。展望台の営業時間とは別です。')
            if pid=='3958':w['hours']=['10:00','16:00']
            if pid=='3449':
                w['end']='2027-01-29';w['ranges']=[['2026-09-04','2027-01-29']]
                for vid in vids:
                    n=V[vid]['name'];period=['2026-11-24','2027-01-29'] if '保健' in n else ['2026-10-23','2026-11-13'] if 'ユートリヤ' in n else ['2026-09-04','2026-10-23']
                    w.setdefault('overrides',{})[vid]={'start':period[0],'end':period[1],'ranges':[period]}
                w['note']+='\n一覧の全体会期と異なり、会場別日程では保健子育て総合センターが2027年1月29日まで。曜日表記に不整合があるため日付を採用。'
            if pid=='3419':
                for vid in vids:
                    r=['2026-10-29','2026-12-20'] if '千葉' in V[vid]['name'] else ['2026-09-04','2026-09-10']
                    w.setdefault('overrides',{})[vid]={'start':r[0],'end':r[1],'ranges':[r]}
            if pid=='3421':w['note']+='\n会場は美術館のMARUGEN100（講座室）。'
            if pid=='3439':w['note']+='\n会場はキャンパス地下1階。'
            if pid=='3944':w['scheduleUnknown']=True;w['note']+='\n複数の展示・行事をまとめた企画。会場別の展示開始・終了は異なります。'
            if pid=='4006':w['note']+='\n詳細ページの終了年表記と一覧に相違あり。この地図は一覧の2027年2月21日を採用。'
            if pid=='3890':
                for vid in vids:
                    if '高校' in V[vid]['name'] or '高等学校' in V[vid]['name']:w.setdefault('overrides',{})[vid]={'dates':['2026-10-10','2026-11-07','2026-12-12']}
                    elif '橘' in V[vid]['name']:w.setdefault('overrides',{})[vid]={'dates':['2026-11-28']}
            W.append(w);matched=[w];added.append(pid)
        for w in matched:
            w['category']=c['category'];w.setdefault('officialPrograms',[]).append(c['url'])
        coverage.append(dict(title=c['title'],category=c['category'],url=c['url'],recordIds=[w['id'] for w in matched]))
    hotel=next((k for k,v in V.items() if v['name']=='第一ホテル両国'),None)
    if hotel:
        dot=next(w for w in W if w['id']=='official-3419');dot['venues'].append(hotel)
        dot.setdefault('overrides',{})[hotel]={'start':'2026-09-11','end':'2026-10-29','ranges':[['2026-09-11','2026-10-29']]}
    for w in W:w.setdefault('category','補足イベント')
    report=dict(checked='2026-12-09',source='https://sumida-artfest.jp/programs/',total=len(catalog),covered=len(coverage),added=len(added),categories=dict(Counter(c['category'] for c in catalog)),programs=coverage)
    Path('dist/coverage.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    esc=html.escape
    rows=''.join('<tr><td>'+esc(c['category'])+'</td><td><a href="'+esc(c['url'])+'" target="_blank" rel="noopener">'+esc(c['title'])+'</a></td><td><a href="./?q='+quote(c['title'])+'">地図の登録を見る</a><small>'+esc('、'.join(c['recordIds']))+'</small></td></tr>' for c in coverage)
    page='''<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>公式プログラムとの照合表</title><style>body{font:16px/1.7 system-ui,sans-serif;max-width:1100px;margin:40px auto;padding:0 20px;color:#173e35;background:#f7f6f0}a{color:#17634f}table{width:100%;border-collapse:collapse;background:white}th,td{text-align:left;border-bottom:1px solid #d6dfda;padding:12px;vertical-align:top}small{display:block;color:#697871;font-size:11px;overflow-wrap:anywhere}input{width:100%;padding:12px;box-sizing:border-box;margin:15px 0;font:inherit}td:first-child{white-space:nowrap}@media(max-width:650px){body{padding:0 12px;font-size:13px}th,td{padding:7px}td:first-child{white-space:normal}}</style><a href="./">← アートマップへ</a><h1>公式プログラムとの照合表</h1><p><b>135 / 135件を収録</b> — 2026年12月9日確認。自主企画29件、公募プロジェクト18件、共催企画21件、連携企画67件。</p><p>公式の<a href="https://sumida-artfest.jp/programs/">プログラム一覧</a>に載るページを全件照合しました。地図には個別作品への分割と補足イベントがあるため、表示件数は公式の企画件数と異なります。各企画内の全出品作品・全公演回を独立して登録したという意味ではありません。未確定の日時・会場は要確認とし、位置が定まらない企画も一覧に残しています。</p><input id="q" aria-label="照合表を検索" placeholder="企画名・分類で検索"><table><thead><tr><th>公式分類</th><th>公式掲載企画</th><th>地図の登録</th></tr></thead><tbody>'''+rows+'''</tbody></table><footer><p>神野研OBOG有志制作</p></footer><script>document.querySelector('#q').oninput=e=>{const q=e.target.value.normalize('NFKC').toLowerCase();for(const r of document.querySelectorAll('tbody tr'))r.hidden=!r.textContent.normalize('NFKC').toLowerCase().includes(q)}</script></html>'''
    Path('dist/coverage.html').write_text(page,encoding='utf-8')
    return report
