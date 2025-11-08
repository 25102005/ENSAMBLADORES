from flask import Flask, render_template, request

app = Flask(__name__)

def procesar_texto_palabras(texto):
    lineas = texto.splitlines()
    palabras_procesadas = []
    for linea in lineas:
        # quitar comentarios ;...
        parte = linea.split(';')[0].strip()
        if parte != "":
            fragmentos = parte.split()
            for frag in fragmentos:
                if ',' in frag:
                    partes = frag.split(',')
                    for i, p in enumerate(partes):
                        if i < len(partes) - 1:
                            palabras_procesadas.append(p + ',')
                        else:
                            palabras_procesadas.append(p)
                else:
                    palabras_procesadas.append(frag)
    return palabras_procesadas

@app.route('/', methods=['GET', 'POST'])
def principal():
    original = ""
    procesado = []
    if request.method == 'POST':
        archivo = request.files.get('archivo')
        texto_form = request.form.get('texto')
        if archivo:
            contenido = archivo.read().decode('utf-8')
            original = contenido
            procesado = procesar_texto_palabras(contenido)
        elif texto_form:
            original = texto_form
            procesado = procesar_texto_palabras(texto_form)
    return render_template('index.html', original=original, procesado=procesado)

@app.route('/integrantes')
def integrantes():
    return render_template('integrantes.html')

if __name__ == '__main__':
    app.run(debug=True)
