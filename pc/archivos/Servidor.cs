// Servidor web mínimo que ofrece una carpeta de música al iPhone.
// Solo entrega las canciones encontradas al abrirse: nadie puede pedir otros archivos del PC.
// Escrito para el compilador que ya trae Windows (C# 5), por eso evita sintaxis moderna.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace MiReproductor
{
    public class Servidor
    {
        static readonly HashSet<string> Musica = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
            ".mp3", ".m4a", ".m4b", ".aac", ".flac", ".wav", ".aif", ".aiff", ".aifc", ".caf", ".ogg", ".oga", ".opus" };
        static readonly HashSet<string> Portadas = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
            "cover", "folder", "front", "portada", "caratula", "album" };
        // Paquetes de este tamaño como máximo: si una descarga falla, se repite poco.
        const long MaximoPaquete = 400L * 1024 * 1024;

        class Archivo { public string Ruta; public string Nombre; public long Tamano; public DateTime Fecha; public bool EsMusica; }
        class Paquete { public string Titulo; public List<Archivo> Archivos; public long Tamano; public int Canciones; }

        readonly string clave;
        readonly string recursos;
        readonly string carpeta;
        readonly List<Paquete> paquetes = new List<Paquete>();
        int generales;
        TcpListener escucha;

        public int Puerto { get; private set; }
        public int Canciones { get; private set; }
        public List<string> Direcciones { get; private set; }

        public Servidor(string carpetaMusica, string carpetaRecursos)
        {
            carpeta = Path.GetFullPath(carpetaMusica).TrimEnd('\\', '/');
            recursos = carpetaRecursos;
            Direcciones = new List<string>();
            clave = NuevaClave();
            Preparar();
        }

        // Forma parte de la dirección: sin ella no se ve nada. Cambia cada vez.
        static string NuevaClave()
        {
            const string letras = "abcdefghjkmnpqrstuvwxyz23456789";
            byte[] azar = new byte[6];
            using (RandomNumberGenerator g = RandomNumberGenerator.Create()) g.GetBytes(azar);
            return new string(azar.Select(b => letras[b % letras.Length]).ToArray());
        }

        // ---------- Contenido ----------

        void Preparar()
        {
            List<Archivo> todos = new List<Archivo>();
            Recorrer(carpeta, "", todos, 0);
            todos = todos.OrderBy(a => a.Nombre, StringComparer.CurrentCultureIgnoreCase).ToList();
            Canciones = todos.Count(a => a.EsMusica);
            if (Canciones == 0) return;

            Repartir("Toda la música", todos);
            DateTime limite = DateTime.Now.AddDays(-7);
            List<Archivo> nuevas = todos.Where(a => !a.EsMusica || a.Fecha > limite).ToList();
            int cantidad = nuevas.Count(a => a.EsMusica);
            if (cantidad > 0 && cantidad < Canciones) Repartir("Añadidas esta semana", ConSusPortadas(nuevas));
            generales = paquetes.Count;

            foreach (IGrouping<string, Archivo> g in todos.GroupBy(a => Padre(a.Nombre)))
                if (g.Any(a => a.EsMusica)) Repartir(g.Key == "" ? "Canciones sueltas" : g.Key, g.ToList());
        }

        static List<Archivo> ConSusPortadas(List<Archivo> lista)
        {
            HashSet<string> carpetas = new HashSet<string>(lista.Where(a => a.EsMusica).Select(a => Padre(a.Nombre)));
            return lista.Where(a => a.EsMusica || carpetas.Contains(Padre(a.Nombre))).ToList();
        }

        static string Padre(string nombre)
        {
            int i = nombre.LastIndexOf('/');
            return i < 0 ? "" : nombre.Substring(0, i);
        }

        static void Recorrer(string ruta, string prefijo, List<Archivo> salida, int nivel)
        {
            if (nivel > 12) return;
            DirectoryInfo d = new DirectoryInfo(ruta);
            FileInfo[] archivos; DirectoryInfo[] carpetas;
            try { archivos = d.GetFiles(); carpetas = d.GetDirectories(); }
            catch (Exception) { return; } // Carpeta sin permiso: se salta.
            foreach (FileInfo f in archivos)
            {
                if (f.Name.StartsWith(".") || f.Length == 0) continue;
                bool musica = Musica.Contains(f.Extension);
                string ext = f.Extension.ToLowerInvariant();
                bool portada = (ext == ".jpg" || ext == ".jpeg" || ext == ".png") && Portadas.Contains(Path.GetFileNameWithoutExtension(f.Name));
                if (!musica && !portada) continue;
                salida.Add(new Archivo { Ruta = f.FullName, Nombre = prefijo + f.Name, Tamano = f.Length, EsMusica = musica,
                    Fecha = f.CreationTime > f.LastWriteTime ? f.CreationTime : f.LastWriteTime });
            }
            foreach (DirectoryInfo sub in carpetas)
            {
                if (sub.Name.StartsWith(".") || (sub.Attributes & (FileAttributes.Hidden | FileAttributes.ReparsePoint)) != 0) continue;
                Recorrer(sub.FullName, prefijo + sub.Name + "/", salida, nivel + 1);
            }
        }

        // Divide una lista en paquetes. Las portadas viajan con el primero que lleve su carpeta y se repiten si hace falta.
        void Repartir(string titulo, List<Archivo> archivos)
        {
            ILookup<string, Archivo> portadas = archivos.Where(a => !a.EsMusica).ToLookup(a => Padre(a.Nombre));
            List<Paquete> partes = new List<Paquete>();
            Paquete actual = null;
            HashSet<string> incluidas = null;
            foreach (Archivo a in archivos.Where(x => x.EsMusica))
            {
                if (actual == null || (actual.Canciones > 0 && actual.Tamano + a.Tamano > MaximoPaquete) || actual.Archivos.Count > 5000)
                {
                    actual = new Paquete { Archivos = new List<Archivo>() };
                    incluidas = new HashSet<string>();
                    partes.Add(actual);
                }
                if (incluidas.Add(Padre(a.Nombre)))
                    foreach (Archivo p in portadas[Padre(a.Nombre)]) { actual.Archivos.Add(p); actual.Tamano += p.Tamano; }
                actual.Archivos.Add(a);
                actual.Tamano += a.Tamano;
                actual.Canciones++;
            }
            for (int i = 0; i < partes.Count; i++)
                partes[i].Titulo = partes.Count == 1 ? titulo : titulo + ", parte " + (i + 1) + " de " + partes.Count;
            paquetes.AddRange(partes);
        }

        // ---------- Red ----------

        public void Iniciar(int preferido)
        {
            for (int p = preferido; ; p++)
            {
                try
                {
                    escucha = new TcpListener(IPAddress.Any, p);
                    escucha.Start(50);
                    Puerto = p;
                    break;
                }
                catch (SocketException) { if (p >= preferido + 20) throw; }
            }
            foreach (string ip in BuscarDirecciones()) Direcciones.Add("http://" + ip + ":" + Puerto + "/" + clave);
            Thread hilo = new Thread(Aceptar);
            hilo.IsBackground = true;
            hilo.Start();
        }

        // Primero las redes con salida (Wi-Fi o cable). Las virtuales no suelen tenerla.
        static List<string> BuscarDirecciones()
        {
            List<string> conSalida = new List<string>(), otras = new List<string>();
            foreach (NetworkInterface n in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (n.OperationalStatus != OperationalStatus.Up || n.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                IPInterfaceProperties datos = n.GetIPProperties();
                bool salida = false;
                try { salida = datos.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any)); }
                catch (Exception) { }
                foreach (UnicastIPAddressInformation d in datos.UnicastAddresses)
                {
                    if (d.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                    string ip = d.Address.ToString();
                    if (ip.StartsWith("169.254.")) continue;
                    (salida ? conSalida : otras).Add(ip);
                }
            }
            return conSalida.Count > 0 ? conSalida : otras;
        }

        void Aceptar()
        {
            while (true)
            {
                TcpClient cliente;
                try { cliente = escucha.AcceptTcpClient(); }
                catch (Exception) { return; }
                // Un hilo por conexión: Safari abre varias y deja algunas esperando.
                Thread hilo = new Thread(Atender);
                hilo.IsBackground = true;
                hilo.Start(cliente);
            }
        }

        void Atender(object objeto)
        {
            using (TcpClient cliente = (TcpClient)objeto)
            {
                try
                {
                    cliente.ReceiveTimeout = 15000;
                    cliente.SendTimeout = 120000;
                    NetworkStream red = cliente.GetStream();
                    string peticion = LeerCabecera(red);
                    if (peticion == null) return;
                    string[] partes = peticion.Split('\r')[0].Split(' ');
                    if (partes.Length < 2 || (partes[0] != "GET" && partes[0] != "HEAD")) { Texto(red, 405, "No permitido", false); return; }
                    bool local = IPAddress.IsLoopback(((IPEndPoint)cliente.Client.RemoteEndPoint).Address);
                    Responder(red, partes[1].Split('?')[0], partes[0] == "HEAD", local);
                    red.Flush();
                    cliente.Client.Shutdown(SocketShutdown.Send);
                }
                catch (Exception) { } // El iPhone cortó la conexión: no hay nada que hacer.
            }
        }

        static string LeerCabecera(NetworkStream red)
        {
            byte[] bloque = new byte[4096];
            StringBuilder texto = new StringBuilder();
            while (texto.Length < 32768)
            {
                int n = red.Read(bloque, 0, bloque.Length);
                if (n <= 0) return null;
                texto.Append(Encoding.ASCII.GetString(bloque, 0, n));
                string t = texto.ToString();
                if (t.IndexOf("\r\n\r\n", StringComparison.Ordinal) >= 0) return t;
            }
            return null;
        }

        void Responder(Stream red, string ruta, bool soloCabecera, bool local)
        {
            if (local && ruta == "/") { Pagina(red, "pc.html", soloCabecera); return; }
            if (local && ruta == "/qr.js") { Enviar(red, 200, "text/javascript; charset=utf-8", File.ReadAllBytes(Path.Combine(recursos, "qr.js")), soloCabecera); return; }
            if (ruta == "/" + clave || ruta == "/" + clave + "/") { Pagina(red, "iphone.html", soloCabecera); return; }
            string prefijo = "/" + clave + "/paquete/";
            int numero;
            if (ruta.StartsWith(prefijo, StringComparison.Ordinal) && int.TryParse(ruta.Substring(prefijo.Length), out numero) && numero >= 0 && numero < paquetes.Count)
            {
                EnviarZip(red, paquetes[numero], soloCabecera);
                return;
            }
            Texto(red, 404, "No existe. Revisa la dirección en la pantalla del PC.", soloCabecera);
        }

        void Pagina(Stream red, string archivo, bool soloCabecera)
        {
            string html = File.ReadAllText(Path.Combine(recursos, archivo), Encoding.UTF8).Replace("/*DATOS*/null", Datos());
            Enviar(red, 200, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(html), soloCabecera);
        }

        string Datos()
        {
            StringBuilder s = new StringBuilder("{\"carpeta\":");
            s.Append(Json(carpeta)).Append(",\"canciones\":").Append(Canciones).Append(",\"generales\":").Append(generales).Append(",\"direcciones\":[");
            s.Append(string.Join(",", Direcciones.Select(d => Json(d)).ToArray())).Append("],\"base\":").Append(Json("/" + clave + "/paquete/")).Append(",\"paquetes\":[");
            s.Append(string.Join(",", paquetes.Select(p => "{\"titulo\":" + Json(p.Titulo) + ",\"canciones\":" + p.Canciones + ",\"tamano\":" + p.Tamano + "}").ToArray()));
            return s.Append("]}").ToString();
        }

        static string Json(string t)
        {
            StringBuilder s = new StringBuilder("\"");
            foreach (char c in t)
            {
                if (c == '"' || c == '\\') s.Append('\\').Append(c);
                else if (c < 32 || c == '<' || c == '>' || c == '&' || c == '\u2028' || c == '\u2029') s.Append("\\u").Append(((int)c).ToString("x4"));
                else s.Append(c);
            }
            return s.Append('"').ToString();
        }

        static void Texto(Stream red, int codigo, string mensaje, bool soloCabecera)
        {
            Enviar(red, codigo, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes(mensaje), soloCabecera);
        }

        static void Enviar(Stream red, int codigo, string tipo, byte[] cuerpo, bool soloCabecera)
        {
            Cabecera(red, codigo, tipo, cuerpo.LongLength, null);
            if (!soloCabecera) red.Write(cuerpo, 0, cuerpo.Length);
        }

        static void Cabecera(Stream red, int codigo, string tipo, long largo, string descarga)
        {
            string c = "HTTP/1.1 " + codigo + (codigo == 200 ? " OK" : " Error") + "\r\nContent-Type: " + tipo + "\r\nContent-Length: " + largo
                + "\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n"
                + (descarga == null ? "" : "Content-Disposition: attachment; filename=\"" + descarga + "\"\r\n") + "\r\n";
            byte[] b = Encoding.ASCII.GetBytes(c);
            red.Write(b, 0, b.Length);
        }

        // ---------- ZIP sin comprimir ----------
        // La música ya está comprimida. Así el tamaño se conoce antes de empezar, Safari puede
        // mostrar el avance y la app extrae cada canción sin abrir el paquete entero.

        static string NombreSeguro(string titulo)
        {
            string plano = titulo.Normalize(NormalizationForm.FormD);
            StringBuilder s = new StringBuilder();
            foreach (char c in plano)
            {
                if (c < 128 && (char.IsLetterOrDigit(c) || c == ' ' || c == '-')) s.Append(c);
                else if (c == '/' || c == '_' || c == '.') s.Append(' ');
            }
            string r = s.ToString().Trim();
            return (r == "" ? "Musica" : r.Length > 60 ? r.Substring(0, 60).Trim() : r) + ".zip";
        }

        void EnviarZip(Stream red, Paquete p, bool soloCabecera)
        {
            List<byte[]> nombres = p.Archivos.Select(a => Encoding.UTF8.GetBytes(a.Nombre)).ToList();
            long total = 22 + p.Archivos.Sum(a => a.Tamano) + nombres.Sum(n => 76L + 2L * n.Length);
            Cabecera(red, 200, "application/zip", total, NombreSeguro(p.Titulo));
            if (soloCabecera) return;

            uint[] sumas = new uint[p.Archivos.Count];
            long[] lugares = new long[p.Archivos.Count];
            long posicion = 0;
            for (int i = 0; i < p.Archivos.Count; i++)
            {
                Archivo a = p.Archivos[i];
                using (FileStream f = new FileStream(a.Ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                {
                    if (f.Length != a.Tamano) throw new IOException("El archivo cambió");
                    sumas[i] = Crc(f);
                    f.Position = 0;
                    lugares[i] = posicion;
                    byte[] cab = Entrada(0x04034b50, sumas[i], a, nombres[i], -1);
                    red.Write(cab, 0, cab.Length);
                    f.CopyTo(red, 1 << 18);
                    posicion += cab.Length + a.Tamano;
                }
            }
            long inicio = posicion;
            for (int i = 0; i < p.Archivos.Count; i++)
            {
                byte[] cab = Entrada(0x02014b50, sumas[i], p.Archivos[i], nombres[i], lugares[i]);
                red.Write(cab, 0, cab.Length);
                posicion += cab.Length;
            }
            MemoryStream m = new MemoryStream();
            BinaryWriter w = new BinaryWriter(m);
            w.Write(0x06054b50u); w.Write((ushort)0); w.Write((ushort)0);
            w.Write((ushort)p.Archivos.Count); w.Write((ushort)p.Archivos.Count);
            w.Write((uint)(posicion - inicio)); w.Write((uint)inicio); w.Write((ushort)0);
            w.Flush();
            red.Write(m.ToArray(), 0, (int)m.Length);
        }

        static byte[] Entrada(uint firma, uint suma, Archivo a, byte[] nombre, long lugar)
        {
            MemoryStream m = new MemoryStream();
            BinaryWriter w = new BinaryWriter(m);
            bool indice = lugar >= 0;
            DateTime f = a.Fecha.Year < 1980 || a.Fecha.Year > 2107 ? new DateTime(1980, 1, 1) : a.Fecha;
            w.Write(firma);
            if (indice) w.Write((ushort)20);
            w.Write((ushort)20); w.Write((ushort)0x0800); w.Write((ushort)0); // nombres en UTF-8, sin comprimir
            w.Write((ushort)(f.Hour << 11 | f.Minute << 5 | f.Second / 2));
            w.Write((ushort)((f.Year - 1980) << 9 | f.Month << 5 | f.Day));
            w.Write(suma); w.Write((uint)a.Tamano); w.Write((uint)a.Tamano);
            w.Write((ushort)nombre.Length); w.Write((ushort)0);
            if (indice) { w.Write((ushort)0); w.Write((ushort)0); w.Write((ushort)0); w.Write((uint)0); w.Write((uint)lugar); }
            w.Write(nombre);
            w.Flush();
            return m.ToArray();
        }

        static readonly uint[] Tabla = CrearTabla();
        static uint[] CrearTabla()
        {
            uint[] t = new uint[256];
            for (uint i = 0; i < 256; i++)
            {
                uint c = i;
                for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320u ^ (c >> 1) : c >> 1;
                t[i] = c;
            }
            return t;
        }
        static uint Crc(Stream s)
        {
            byte[] b = new byte[1 << 18];
            uint c = 0xFFFFFFFFu;
            int n;
            while ((n = s.Read(b, 0, b.Length)) > 0)
                for (int i = 0; i < n; i++) c = Tabla[(c ^ b[i]) & 0xFF] ^ (c >> 8);
            return ~c;
        }
    }
}
