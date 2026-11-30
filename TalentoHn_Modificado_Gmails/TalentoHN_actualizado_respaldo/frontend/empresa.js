
const API = "http://127.0.0.1:8000";
const token = localStorage.getItem("th_token") || "";

const H = {
    Authorization: "Bearer " + token,
    "Content-Type": "application/json"
};

const $ = id => document.getElementById(id);

let perfilEmpresaExiste = false;

// Mensajes
const msg = texto => {
    $("mensaje").textContent = texto;
};

// Escapar texto para HTML
const esc = texto =>
    String(texto ?? "").replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[caracter]));

// CORRECCIÓN: CONSTRUIR CORRECTAMENTE LAS RUTAS DE IMÁGENES
function rutaImagen(ruta) {
    if (!ruta) return "";

    ruta = String(ruta).replace(/\\/g, "/");

    if (ruta.startsWith("http://") || ruta.startsWith("https://")) {
        return ruta;
    }

    return API + (ruta.startsWith("/") ? ruta : "/" + ruta);
}

// Conexión con FastAPI
async function api(path, opt = {}) {
    const respuesta = await fetch(API + path, {
        ...opt,
        headers: {
            ...H,
            ...(opt.headers || {})
        }
    });

    const datos = await respuesta.json().catch(() => ({
        detail: "Respuesta inválida"
    }));

    if (!respuesta.ok) {
        throw Error(datos.detail || "Error en la solicitud");
    }

    return datos;
}

// Cerrar sesión
function salir() {
    localStorage.removeItem("th_token");
    location.href = "index.html";
}

// Navegación entre pestañas
document.querySelectorAll("[data-tab]").forEach(boton => {
    boton.onclick = () => {
        document.querySelectorAll(".tabs button").forEach(x =>
            x.classList.toggle("active", x === boton)
        );

        document.querySelectorAll(".pane").forEach(x =>
            x.classList.toggle("active", x.id === boton.dataset.tab)
        );
    };
});

// MOSTRAR LOGO
function mostrarLogo(ruta) {
    const imagen = $("logo-preview");

    if (!imagen) return;

    if (!ruta) {
        imagen.removeAttribute("src");
        imagen.style.display = "none";
        return;
    }

    imagen.onerror = () => {
        console.error("No se pudo cargar el logo:", imagen.src);
        imagen.style.display = "none";
        msg("El logo se guardó, pero no se pudo visualizar. Comprueba la ruta del archivo.");
    };

    imagen.onload = () => {
        imagen.style.display = "block";
    };

    imagen.src = rutaImagen(ruta);
}

// CARGAR INFORMACIÓN DE LA EMPRESA
async function iniciar() {
    if (!token) {
        salir();
        return;
    }

    try {
        const yo = await api("/auth/yo", {
            headers: {
                Authorization: "Bearer " + token
            }
        });

        if (yo.rol !== "empresa") {
            throw Error("Esta cuenta no es empresarial.");
        }

        $("empresa-correo").textContent = yo.correo;

        let perfil;

        try {
            perfil = await api("/empresas/mi-perfil");
            perfilEmpresaExiste = true;
        } catch (error) {
            document.querySelector('[data-tab="perfil"]').click();
            msg("Completa primero el perfil de tu empresa.");
            return;
        }

        $("saludo").textContent = "Bienvenida, " + perfil.nombre;

        const formulario = $("form-empresa");

        Object.keys(perfil).forEach(campo => {
            if (formulario.elements[campo]) {
                formulario.elements[campo].value = perfil[campo] || "";
            }
        });

        // CARGAR LOGO GUARDADO
        mostrarLogo(perfil.logo);

        await Promise.all([
            cargarVacantes(),
            cargarPostulaciones(),
            buscarCandidatos()
        ]);

    } catch (error) {
        msg(error.message);

        if (error.message.includes("cuenta")) {
            setTimeout(salir, 1500);
        }
    }
}

// GUARDAR PERFIL EMPRESARIAL
$("form-empresa").onsubmit = async evento => {
    evento.preventDefault();

    try {
        const datos = Object.fromEntries(
            new FormData(evento.target)
        );

        await api("/empresas/perfil", {
            method: perfilEmpresaExiste ? "PUT" : "POST",
            body: JSON.stringify(datos)
        });

        perfilEmpresaExiste = true;

        msg("Perfil empresarial guardado correctamente.");

    } catch (error) {
        msg(error.message);
    }
};

// SUBIR LOGO DE LA EMPRESA
$("logo-file").onchange = async evento => {
    const archivo = evento.target.files[0];

    if (!archivo) return;

    if (!archivo.type.startsWith("image/")) {
        msg("Selecciona un archivo de imagen válido.");
        evento.target.value = "";
        return;
    }

    const formulario = new FormData();
    formulario.append("file", archivo);

    try {
        msg("Subiendo logo...");

        const respuesta = await fetch(API + "/empresas/logo", {
            method: "POST",
            headers: {
                Authorization: "Bearer " + token
            },
            body: formulario
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            throw Error(datos.detail || "No se pudo subir el logo.");
        }

        // MOSTRAR INMEDIATAMENTE EL LOGO SUBIDO
        mostrarLogo(datos.logo);

        msg("Logo guardado correctamente.");

    } catch (error) {
        msg(error.message);
    }
};

// PUBLICAR VACANTE
$("form-vacante").onsubmit = async evento => {
    evento.preventDefault();

    const datos = Object.fromEntries(
        new FormData(evento.target)
    );

    ["salario_min", "salario_max"].forEach(campo => {
        datos[campo] = datos[campo]
            ? Number(datos[campo])
            : null;
    });

    try {
        const respuesta = await api("/vacantes", {
            method: "POST",
            body: JSON.stringify(datos)
        });

        msg(respuesta.mensaje);

        evento.target.reset();

        await cargarVacantes();

    } catch (error) {
        msg(error.message);
    }
};

// FORMATO DE SALARIOS
function salario(minimo, maximo) {
    const formato = numero =>
        "L " + Number(numero).toLocaleString("es-HN");

    if (minimo == null && maximo == null) {
        return "Salario no especificado";
    }

    if (minimo != null && maximo != null) {
        return formato(minimo) + " - " + formato(maximo);
    }

    if (minimo != null) {
        return "Desde " + formato(minimo);
    }

    return "Hasta " + formato(maximo);
}

// CARGAR MIS VACANTES
async function cargarVacantes() {
    try {
        const vacantes = await api("/empresas/mis-vacantes");

        $("num-vacantes").textContent = vacantes.length;

        $("lista-vacantes").innerHTML =
            vacantes.map(vacante => `
                <article class="item">
                    <h3>${esc(vacante.titulo)}</h3>

                    <b>${salario(
                        vacante.salario_min,
                        vacante.salario_max
                    )}</b>

                    <p>
                        ${esc(vacante.ubicacion || "Ubicación no indicada")}
                        · ${esc(vacante.estado)}
                    </p>

                    <p>${esc(vacante.descripcion)}</p>
                </article>
            `).join("") || "Aún no has publicado vacantes.";

    } catch (error) {
        msg(error.message);
    }
}

// CARGAR POSTULACIONES
async function cargarPostulaciones() {
    try {
        const postulaciones = await api("/empresas/postulaciones");

        $("num-postulaciones").textContent = postulaciones.length;

        $("lista-postulaciones").innerHTML =
            postulaciones.map(p => `
                <article class="item">
                    <h3>
                        ${esc(p.nombres)} ${esc(p.apellidos)}
                    </h3>

                    <b>${esc(p.titulo)}</b>

                    <p>${esc(p.telefono || "")}</p>

                    <p>${esc(p.resumen_profesional || "")}</p>

                    <p><strong>Estado:</strong> ${esc(etiquetasEstadoEmpresa[p.estado] || p.estado)}</p>
                    <label style="display:block;margin-top:10px">
                        Actualizar estado
                        <select id="estado-post-${Number(p.postulacion_id)}" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:8px;margin-top:6px">
                            <option value="en_revision" ${p.estado === "en_revision" ? "selected" : ""}>En revisión</option>
                            <option value="preseleccionada" ${p.estado === "preseleccionada" ? "selected" : ""}>Preseleccionada / Finalista</option>
                            <option value="rechazada" ${p.estado === "rechazada" ? "selected" : ""}>No seleccionada</option>
                            <option value="contratada" ${p.estado === "contratada" ? "selected" : ""}>Contratada</option>
                        </select>
                    </label>
                    <textarea id="comentario-post-${Number(p.postulacion_id)}" placeholder="Comentario opcional para la persona postulante" style="width:100%;box-sizing:border-box;margin-top:8px;padding:10px;border:1px solid var(--line);border-radius:8px"></textarea>
                    <button class="btn btn-primary" style="margin-top:8px" onclick="cambiarEstadoPostulacion(${Number(p.postulacion_id)})">
                        Guardar estado y notificar
                    </button>
                </article>
            `).join("") || "Todavía no hay postulaciones.";

    } catch (error) {
        msg(error.message);
    }
}

const etiquetasEstadoEmpresa = {
    recibida: "Recibida",
    en_revision: "En revisión",
    preseleccionada: "Preseleccionada / Finalista",
    rechazada: "No seleccionada",
    contratada: "Contratada"
};

async function cambiarEstadoPostulacion(id) {
    try {
        const estado = document.getElementById("estado-post-" + id).value;
        const comentario = document.getElementById("comentario-post-" + id).value.trim();
        const resultado = await api("/empresas/postulaciones/" + id + "/estado", {
            method: "PUT",
            body: JSON.stringify({ estado, comentario })
        });
        msg(resultado.mensaje || "Estado actualizado.");
        await cargarPostulaciones();
    } catch (error) {
        msg(error.message);
    }
}

// BUSCAR CANDIDATOS
async function buscarCandidatos() {
    try {
        const busqueda = encodeURIComponent(
            $("q-candidato").value || ""
        );

        const candidatos = await api(
            "/empresas/candidatos?q=" + busqueda
        );

        $("num-candidatos").textContent = candidatos.length;

        $("lista-candidatos").innerHTML =
            candidatos.map(c => `
                <article class="item">

                    ${c.foto_perfil ? `
                        <img
                            class="avatar"
                            src="${esc(rutaImagen(c.foto_perfil))}"
                            alt="Fotografía del candidato"
                        >
                    ` : ""}

                    <h3>
                        ${esc(c.nombres)} ${esc(c.apellidos)}
                    </h3>

                    <p>${esc(c.experiencias || "Experiencia no indicada")}</p>

                    <p>${esc(c.habilidades || "")}</p>

                    <p>${esc(c.resumen_profesional || "")}</p>

                    <small>${esc(c.direccion || "")}</small>

                    <p>
                        <button
                            class="btn btn-light"
                            onclick="verCandidato(${c.candidato_id})"
                        >
                            Ver currículum completo
                        </button>
                    </p>

                </article>
            `).join("") ||
            "No hay candidatos visibles que coincidan. Los candidatos deben habilitar la visibilidad para empresas.";

    } catch (error) {
        msg(error.message);
    }
}

// VER CURRÍCULUM COMPLETO
async function verCandidato(id) {
    try {
        const datos = await api("/empresas/candidatos/" + id);

        const candidato = datos.perfil;

        $("detalle-candidato").innerHTML = `
            <article class="panel-card">

                <h2>
                    Currículum:
                    ${esc(candidato.nombres)}
                    ${esc(candidato.apellidos)}
                </h2>

                ${candidato.foto_perfil ? `
                    <img
                        class="avatar"
                        src="${esc(rutaImagen(candidato.foto_perfil))}"
                        alt="Fotografía del candidato"
                    >
                ` : ""}

                <p>
                    ${esc(candidato.telefono || "")}
                    · ${esc(candidato.direccion || "")}
                </p>

                <p>
                    ${esc(candidato.resumen_profesional || "")}
                </p>

                <h3>Experiencia laboral</h3>

                ${datos.experiencias.map(x => `
                    <p>
                        <b>${esc(x.cargo)}</b>
                        — ${esc(x.empresa)}
                        (${esc(x.fecha_inicio)} -
                        ${esc(x.fecha_fin || "Actualidad")})

                        <br>

                        ${esc(x.descripcion || "")}
                    </p>
                `).join("") || "Sin experiencia registrada"}

                <h3>Formación académica</h3>

                ${datos.formacion.map(x => `
                    <p>
                        <b>${esc(x.titulo)}</b>
                        — ${esc(x.institucion)}
                        (${esc(x.estado)})
                    </p>
                `).join("") || "Sin formación registrada"}

                <h3>Habilidades</h3>

                <p>
                    ${datos.habilidades.map(x =>
                        esc(x.nombre) + " · " + esc(x.nivel)
                    ).join(", ") || "Sin habilidades registradas"}
                </p>

            </article>
        `;

    } catch (error) {
        msg(error.message);
    }
}

// INICIAR PANEL EMPRESARIAL
iniciar();
