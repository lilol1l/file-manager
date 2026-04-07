const readline = require('readline');
const fs = require('fs');
const fsPromises = require('fs/promises');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
const { pipeline } = require('stream');
const { promisify } = require('util');

const pipelineAsync = promisify(pipeline);

let username = '';
let currentDir = os.homedir();

const getFullPath = (filePath) => path.resolve(currentDir, filePath);

const up = () => {
  const parent = path.resolve(currentDir, '..');
  const root = path.parse(currentDir).root;
  if (parent.length >= root.length) currentDir = parent;
};

const cd = async (target) => {
  const newPath = path.isAbsolute(target) ? target : path.resolve(currentDir, target);
  try {
    const stat = await fsPromises.stat(newPath);
    if (stat.isDirectory()) currentDir = newPath;
    else console.log('Operation failed');
  } catch { console.log('Operation failed'); }
};

const ls = async () => {
  try {
    const items = await fsPromises.readdir(currentDir, { withFileTypes: true });
    const dirs = items.filter(i => i.isDirectory()).map(i => i.name).sort();
    const files = items.filter(i => i.isFile()).map(i => i.name).sort();
    console.log('\n📁 ПАПКИ:');
    dirs.forEach(d => console.log(`   📁 ${d}`));
    console.log('\n📄 ФАЙЛЫ:');
    files.forEach(f => console.log(`   📄 ${f}`));
    console.log('');
  } catch { console.log('Operation failed'); }
};

const cat = async (filePath) => {
  const fullPath = getFullPath(filePath);
  const stream = fs.createReadStream(fullPath, 'utf8');
  return new Promise((resolve) => {
    stream.on('data', chunk => process.stdout.write(chunk));
    stream.on('end', () => { console.log('\n'); resolve(); });
    stream.on('error', () => { console.log('Operation failed'); resolve(); });
  });
};

const add = async (fileName) => {
  try {
    await fsPromises.writeFile(getFullPath(fileName), '');
    console.log(`Файл ${fileName} создан`);
  } catch { console.log('Operation failed'); }
};

const rn = async (oldName, newName) => {
  try {
    const oldPath = getFullPath(oldName);
    const newPath = path.join(path.dirname(oldPath), newName);
    await fsPromises.rename(oldPath, newPath);
    console.log(`Переименован в ${newName}`);
  } catch { console.log('Operation failed'); }
};

const cp = async (source, destDir) => {
  const srcPath = getFullPath(source);
  const destPath = path.resolve(currentDir, destDir, path.basename(srcPath));
  const readStream = fs.createReadStream(srcPath);
  const writeStream = fs.createWriteStream(destPath);
  return new Promise((resolve) => {
    readStream.pipe(writeStream);
    writeStream.on('finish', () => { console.log('Скопировано'); resolve(); });
    writeStream.on('error', () => { console.log('Operation failed'); resolve(); });
    readStream.on('error', () => { console.log('Operation failed'); resolve(); });
  });
};

const mv = async (source, destDir) => {
  await cp(source, destDir);
  await rm(source);
  console.log('Перемещено');
};

const rm = async (filePath) => {
  try {
    await fsPromises.unlink(getFullPath(filePath));
    console.log('Удален');
  } catch { console.log('Operation failed'); }
};

const osInfo = (flag) => {
  switch(flag) {
    case '--EOL': console.log(JSON.stringify(os.EOL)); break;
    case '--cpus':
      const cpus = os.cpus();
      console.log(`Всего: ${cpus.length}`);
      cpus.forEach((cpu, i) => console.log(`${i+1}. ${cpu.model} (${(cpu.speed/1000).toFixed(2)} GHz)`));
      break;
    case '--homedir': console.log(os.homedir()); break;
    case '--username': console.log(os.userInfo().username); break;
    case '--architecture': console.log(process.arch); break;
    default: console.log('Invalid input');
  }
};

const hash = async (filePath) => {
  const fullPath = getFullPath(filePath);
  const hashStream = crypto.createHash('sha256');
  const readStream = fs.createReadStream(fullPath);
  return new Promise((resolve) => {
    readStream.on('data', chunk => hashStream.update(chunk));
    readStream.on('end', () => { console.log(hashStream.digest('hex')); resolve(); });
    readStream.on('error', () => { console.log('Operation failed'); resolve(); });
  });
};

const compress = async (source, dest) => {
  try {
    await pipelineAsync(
      fs.createReadStream(getFullPath(source)),
      zlib.createBrotliCompress(),
      fs.createWriteStream(getFullPath(dest))
    );
    console.log('Сжато');
  } catch { console.log('Operation failed'); }
};

const decompress = async (source, dest) => {
  try {
    await pipelineAsync(
      fs.createReadStream(getFullPath(source)),
      zlib.createBrotliDecompress(),
      fs.createWriteStream(getFullPath(dest))
    );
    console.log('Распаковано');
  } catch { console.log('Operation failed'); }
};

const executeCommand = async (input) => {
  const parts = input.trim().split(' ');
  const cmd = parts[0];
  const args = parts.slice(1);
  
  switch(cmd) {
    case 'up': up(); break;
    case 'cd': if(args[0]) await cd(args[0]); else console.log('Invalid input'); break;
    case 'ls': await ls(); break;
    case 'cat': if(args[0]) await cat(args[0]); else console.log('Invalid input'); break;
    case 'add': if(args[0]) await add(args[0]); else console.log('Invalid input'); break;
    case 'rn': if(args[0] && args[1]) await rn(args[0], args[1]); else console.log('Invalid input'); break;
    case 'cp': if(args[0] && args[1]) await cp(args[0], args[1]); else console.log('Invalid input'); break;
    case 'mv': if(args[0] && args[1]) await mv(args[0], args[1]); else console.log('Invalid input'); break;
    case 'rm': if(args[0]) await rm(args[0]); else console.log('Invalid input'); break;
    case 'os': if(args[0]) osInfo(args[0]); else console.log('Invalid input'); break;
    case 'hash': if(args[0]) await hash(args[0]); else console.log('Invalid input'); break;
    case 'compress': if(args[0] && args[1]) await compress(args[0], args[1]); else console.log('Invalid input'); break;
    case 'decompress': if(args[0] && args[1]) await decompress(args[0], args[1]); else console.log('Invalid input'); break;
    case '.exit': return true;
    case '': return false;
    default: console.log('Invalid input');
  }
  return false;
};

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

const start = () => {
  const args = process.argv.slice(2);
  const userArg = args.find(arg => arg.startsWith('--username='));
  username = userArg ? userArg.split('=')[1] : 'User';
  
  console.log(`\nWelcome to the File Manager, ${username}!`);
  console.log(`You are currently in ${currentDir}`);
  
  rl.on('line', async (input) => {
    const shouldExit = await executeCommand(input);
    if (shouldExit) {
      console.log(`\nThank you for using File Manager, ${username}, goodbye!\n`);
      rl.close();
      process.exit(0);
    }
    console.log(`You are currently in ${currentDir}`);
    rl.prompt();
  });
  
  rl.on('SIGINT', () => {
    console.log(`\n\nThank you for using File Manager, ${username}, goodbye!\n`);
    rl.close();
    process.exit(0);
  });
  
  rl.prompt();
};

start();
