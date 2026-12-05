"""Testes automáticos do Pendências Diárias (opcional, para quem desenvolve).

Como rodar (precisa de Python 3 e Playwright: pip install playwright && playwright install chromium):
    python testes/testar_app.py            # na pasta do app
    python testes/testar_app.py --fotos    # também salva imagens da tela em testes/fotos/
Abre o app num navegador simulando um iPhone, executa os fluxos principais e mostra OK/FALHOU.
"""
import datetime, http.server, json, os, socketserver, sys, threading
from functools import partial
from playwright.sync_api import sync_playwright

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOTOS = os.path.join(APP, 'testes', 'fotos')
CHROME = os.environ.get('CHROME_PATH')  # opcional: caminho de um Chrome/Chromium
IPHONE_UA = ('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 '
             '(KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1')
d = datetime.date.today()
D = lambda k: (d + datetime.timedelta(days=k)).isoformat()

# Dados no formato antigo (V13) para testar a migração
DADOS = {"categories": ["Pessoal", "Trabalho", "Outras"], "colors": {"Pessoal": "#2f80ed", "Trabalho": "#27ae60", "Outras": "#e67e22"}, "items": [
    {"id": "1", "date": D(0), "title": "Enviar relatório mensal", "category": "Trabalho", "done": False, "important": True},
    {"id": "2", "date": D(0), "title": "Comprar pão", "category": "Pessoal", "done": False},
    {"id": "3", "date": D(0), "title": "Revisar contrato do cliente", "category": "Trabalho", "done": False},
    {"id": "4", "date": D(0), "title": "Academia", "category": "Pessoal", "done": True},
    {"id": "5", "date": D(-2), "title": "Ligar para o banco", "category": "Pessoal", "done": False, "moves": 3},
    {"id": "6", "date": D(-1), "title": "Responder e-mails do projeto", "category": "Trabalho", "done": False},
    {"id": "7", "date": D(1), "title": "Dentista", "category": "Pessoal", "done": False},
    {"id": "8", "date": D(2), "title": "Reunião de equipe", "category": "Trabalho", "done": False},
]}

resultados = []
def ok(nome, cond):
    resultados.append((nome, bool(cond))); print(('OK      ' if cond else 'FALHOU  ') + nome)

def servidor():
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = partial(H, directory=APP)
    s = socketserver.TCPServer(('127.0.0.1', 0), h); threading.Thread(target=s.serve_forever, daemon=True).start(); return s

def main():
    fotos = '--fotos' in sys.argv
    if fotos: os.makedirs(FOTOS, exist_ok=True)
    foto = lambda pg, n: fotos and pg.screenshot(path=os.path.join(FOTOS, n + '.png'))
    srv = servidor(); url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    erros = []
    with sync_playwright() as p:
        b = p.chromium.launch(**({'executable_path': CHROME} if CHROME else {}))
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                            locale='pt-BR', user_agent=IPHONE_UA, color_scheme='light')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and erros.append(m.text))
        dados = lambda: pg.evaluate("JSON.parse(localStorage.getItem('pendencias-pwa-v1'))")
        pg.goto(url); pg.evaluate("([k,v,t])=>{localStorage.clear();localStorage.setItem(k,v);localStorage.setItem('pendencias-last-backup',t)}",
                                  ['pendencias-pwa-v1', json.dumps(DADOS), D(0)])
        pg.reload(); pg.wait_for_selector('#list .itemwrap'); pg.wait_for_timeout(300)

        ok('abre sem erros com dados da V13', not erros)
        ok('app iniciou (sem aviso de falha)', pg.evaluate('window.__appOk===true'))
        ok('mostra a versão', pg.inner_text('#appVersion').startswith('V'))
        ok('atrasadas aparecem no topo', 'Atrasadas (2)' in pg.inner_text('#list'))
        ok('semana com 7 dias', pg.locator('#week .wday').count() == 7)
        def arrastar(dx):
            pg.evaluate('''dx=>{const w=document.getElementById('week'),r=w.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
              const t=(type,cx)=>{const tc=new Touch({identifier:1,target:w,clientX:cx,clientY:y});w.dispatchEvent(new TouchEvent(type,{touches:type==='touchend'?[]:[tc],changedTouches:[tc],bubbles:true}))};
              t('touchstart',x);t('touchmove',x+dx/2);t('touchmove',x+dx);t('touchend',x+dx)}''', dx); pg.wait_for_timeout(500)
        arrastar(-160)
        ok('arrastar semana para a esquerda vai +7 dias', pg.input_value('#date') == D(7))
        arrastar(160); arrastar(160)
        ok('arrastar para a direita volta semanas', pg.input_value('#date') == D(-7))
        pg.click('#today')
        ok('cópia automática do dia criada', D(0) in pg.evaluate("JSON.parse(localStorage.getItem('pendencias-snapshots'))"))
        foto(pg, '1-principal')

        # Nova pendência com repetição e lembrete
        pg.click('#fab'); pg.fill('#mf_title', 'Tomar remédio'); pg.click('details.more summary')
        pg.select_option('#mf_repeat', 'daily'); pg.fill('#mf_remind', '08:00'); pg.fill('#mf_notes', 'Depois do café')
        foto(pg, '2-nova')
        pg.click('#modalOk'); pg.wait_for_timeout(150)
        novo = next(i for i in dados()['items'] if i['title'] == 'Tomar remédio')
        ok('nova pendência salva com repetição, lembrete e observação', novo['repeat'] == 'daily' and novo['remind'] == '08:00' and novo['notes'] == 'Depois do café')
        ok('formato de dados atualizado (schemaVersion 2 e datas de controle)', dados()['schemaVersion'] == 2 and 'createdAt' in novo)

        # Concluir pendência repetida cria a próxima
        pg.locator('.itemwrap', has_text='Tomar remédio').locator('input[type=checkbox]').click(); pg.wait_for_timeout(150)
        ok('concluir repetida cria a de amanhã', any(i['title'] == 'Tomar remédio' and i['date'] == D(1) and not i['done'] for i in dados()['items']))
        ok('aviso mostra a próxima data', 'Próxima' in pg.inner_text('#toastMsg'))

        # Duplicada pede confirmação
        pg.click('#fab'); pg.fill('#mf_title', 'comprar pão'); pg.select_option('#mf_category', 'Pessoal'); pg.click('#modalOk')
        ok('avisa pendência duplicada', 'Já existe' in pg.inner_text('#modalError'))
        pg.click('#modalOk'); pg.wait_for_timeout(100)
        ok('segundo toque salva mesmo assim', sum(1 for i in dados()['items'] if i['title'].lower() == 'comprar pão') == 2)
        pg.click('#toastAction')  # desfazer
        ok('desfazer a criação', sum(1 for i in dados()['items'] if i['title'].lower() == 'comprar pão') == 1)

        # Editar: adiar para amanhã
        pg.click('text=Revisar contrato do cliente'); pg.wait_for_timeout(150); foto(pg, '3-editar')
        pg.click('#modalExtras >> text=Amanhã'); pg.wait_for_timeout(150)
        it = next(i for i in dados()['items'] if i['id'] == '3')
        ok('adiar para amanhã com um toque', it['date'] == D(1) and it.get('moves') == 1)
        pg.click('#toastAction')

        # Ordem manual
        pg.click('#sortBtn'); pg.wait_for_timeout(100)
        antes = pg.locator('#list .title').all_inner_texts()
        pg.locator('.itemwrap.reorder').first.locator('.move button').nth(1).click(); pg.wait_for_timeout(100)
        depois = pg.locator('#list .title').all_inner_texts()
        ok('ordem manual move para baixo', antes[0] == depois[1] and antes[1] == depois[0])
        foto(pg, '4-ordenar')
        pg.click('text=✓ Pronto')
        hoje = [t for t in pg.locator('#list > .itemwrap .title').all_inner_texts()][2:]  # pula as 2 atrasadas
        ok('ordem manual fica salva', hoje[:2] == depois[:2])

        # Busca em observações
        pg.fill('#search', 'café'); pg.wait_for_timeout(100)
        ok('busca encontra pela observação', 'Tomar remédio' in pg.inner_text('#list'))
        pg.fill('#search', '')

        # Calendário (.ics)
        ics = pg.evaluate("import('./taskform.js').then(m=>m.buildICS({title:'Teste, ok',date:'%s',remind:'14:30',repeat:'weekdays',notes:'a;b'}))" % D(0))
        ok('arquivo de calendário com alarme e repetição', 'BEGIN:VALARM' in ics and 'BYDAY=MO,TU,WE,TH,FR' in ics and 'SUMMARY:Teste\\, ok' in ics and 'T143000' in ics)

        gurl = pg.evaluate("import('./taskform.js').then(m=>m.googleCalendarUrl({title:'Dentista',date:'%s',remind:'14:30',repeat:'weekly',notes:''}))" % D(0))
        ok('link do Google Agenda com data, hora e repetição', 'calendar.google.com' in gurl and 'T143000' in gurl and 'FREQ%3DWEEKLY' in gurl)
        pg.click('text=Enviar relatório mensal'); pg.click('#modalExtras >> text=Calendário')
        ok('botão Calendário mostra as duas opções', pg.locator('#calPanel button').count() == 2)
        ok('botão Abrir app Arquivos no iPhone', pg.locator('#calPanel a.btnlink').get_attribute('href') == 'shareddocuments://')
        pg.click('#modalCancel')

        # Aba Categorias e Backup
        pg.click('#tabSettings'); pg.wait_for_timeout(150)
        ok('resumo mostra concluídas da semana', int(pg.inner_text('#kpiDone')) >= 1)
        ok('mais adiadas listadas', 'Ligar para o banco' in pg.inner_text('#mostMoved'))
        ok('cópias automáticas listadas', pg.locator('#snapList .snaprow').count() >= 1)
        foto(pg, '5-resumo')

        # Restaurar cópia automática + desfazer
        n = len(dados()['items']); pg.locator('#snapList button').first.click(); pg.click('#modalOk'); pg.wait_for_timeout(100)
        ok('restaurar cópia automática', len(dados()['items']) == len(DADOS['items']))
        pg.click('#toastAction'); ok('desfazer restauração', len(dados()['items']) == n)

        # Tema escuro
        pg.click('#tabAgenda'); pg.click('#theme'); pg.click('#theme')
        ok('tema escuro', pg.evaluate("document.body.classList.contains('dark')"))
        pg.wait_for_timeout(200); foto(pg, '6-escuro')

        ok('nenhum erro no console durante os testes', not erros)
        if erros: print('\n'.join(erros))
        b.close()
    srv.shutdown()
    falhas = [n for n, c in resultados if not c]
    print(f'\n{len(resultados) - len(falhas)} de {len(resultados)} testes OK')
    sys.exit(1 if falhas else 0)

if __name__ == '__main__':
    main()
