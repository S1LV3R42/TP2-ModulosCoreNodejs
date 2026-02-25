// import fs from 'fs';

// // Leer un archivo de manera asincrona
// fs.readFile('./data/example.txt', 'utf8', (err, data) => {
//     if (err) throw err;
//     console.log('Contenido del archivo:', data);
// });

// // Escribir en un nuevo archivo
// fs.writeFile('./data/newfile.txt', 'Contenido nuevo', (err) => {
//     if (err) throw err;
//     console.log('Archivo creado y escrito');
// });

// // Renombrar un archivo
// fs.rename('./data/newfile.txt', './data/renamedfile.txt', (err) => {
//     if (err) throw err;
//     console.log('Archivo renombrado');
// });

// Corrección en orden de las operaciones para evitar errores
import fs from 'fs';

// 1. Leer un archivo de manera asincrona
fs.readFile('./data/example.txt', 'utf8', (err, data) => { 
    if (err) throw err; 
    console.log('Contenido del archivo:', data); 
});

// 2. Escribir en un nuevo archivo (y, al terminar, 3. Renombrarlo)
fs.writeFile('./data/newfile.txt', 'Contenido nuevo', (err) => { 
    if (err) throw err; 
    console.log('Archivo creado y escrito'); 

    // 3. Renombrar un archivo (AHORA se ejecuta solo DESPUÉS de que writeFile termine)
    fs.rename('./data/newfile.txt', './data/renamedfile.txt', (err) => { 
        if (err) throw err; 
        console.log('Archivo renombrado'); 
    }); 
});