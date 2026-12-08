const port = process.env.PORT || 4000;
const express = require("express");
const app = express();
const mongoose =  require("mongoose");
const jwt = require("jsonwebtoken");
const multer = require("multer");

const fs = require("fs");
const path = require("path");
const cors =  require("cors");
const { error } = require("console");
const { generateFashionResponse, generateVisualSearchResponse } = require("./aiAssistant");

// Load backend/.env if present (zero external dependencies)
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (match && !process.env[match[1]]) {
            process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
        }
    }
}

app.set("trust proxy", 1);
app.use(express.json());
app.use(cors());

const jwtSecret = process.env.JWT_SECRET || "secret-ecom";
const mongoUri =
    process.env.MONGODB_URI ||
    "mongodb+srv://himanipatel:himanipateldb123@cluster0.jpnvnyr.mongodb.net/stitchnoor";

//Database Connectin with MongoDB
mongoose
    .connect(mongoUri)
    .then(() => console.log("Connected to MongoDB"))
    .catch((err) => console.warn("MongoDB connection warning:", err.message));

//API creation
const frontendBuildDir = path.join(__dirname, "..", "frontend", "build");
if (fs.existsSync(frontendBuildDir)) {
    app.use(express.static(frontendBuildDir));
}

app.get("/",(req, res)=>{
    res.send("Express App is Running")
})

//App storage Engine
const uploadDir = path.join(__dirname, "upload", "images");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
    destination: uploadDir,
    filename:(req, file,cb)=>{
        return cb(null,`${file.fieldname}_${Date.now()}${path.extname(file.originalname)}`)
    }
})

const upload = multer({storage:storage})

// Creating Upload EndPoint for images
app.use('/images', express.static(uploadDir))

app.post("/upload",upload.single('product'),(req,res)=>{
    const baseUrl = process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;
    res.json({
        success:1,
        image_url:`${baseUrl}/images/${req.file.filename}`
    })

})

//Schema for creating products
const Product = mongoose.model("Product",{
    id:{
        type: Number,
        required:true,
    },
    name:{
        type:String,
        required:true,
    },
    image: {
        type:String,
        required:true,
    },
    category:{
        type:String,
        required:true,
    },
    new_price:{
        type:Number,
        required:true,
    },
    old_price:{
        type:Number,
        required:true,
    },
    date:{
        type:Date,
        default:Date.now,
    },
    available:{
        type:Boolean,
        default:true,
    },
})

app.post('/addproduct',async (req, res)=>{
    let products = await Product.find({});
    let id;
    if(products.length>0)
    {
        let last_product_array = products.slice(-1);
        let last_product = last_product_array[0];
        id = last_product.id+1;
    }
    else{
        id=1;
    }
    const product =  new Product({
        id:id,
        name:req.body.name,
        image:req.body.image,
        category:req.body.category,
        new_price:req.body.new_price,
        old_price:req.body.old_price,
    });
    console.log(product);
    await product.save(); //saved data in database
    console.log("Saved");
    res.json({  //generate responise for frontend
        success:true,
        name:req.body.name,

    })
})


//Creating API For deleting products
app.post('/removeproduct', async (req, res)=>{
    await Product.findOneAndDelete({id:req.body.id});
    console.log("Removed");
    res.json({
        success:true,
        name:req.body.name,
     })
})


//Creating API for getting all products
app.get('/allproducts',async(req,res)=>{
    if (mongoose.connection.readyState !== 1) {
        return res.send([]);
    }
    try {
        let products = await Product.find({}).maxTimeMS(3000);
        console.log("All Products Fetched");
        res.send(products);
    } catch (err) {
        console.warn("All Products DB warning:", err.message);
        res.send([]);
    }
})

//Schema creating for User Model
const Users = mongoose.model('Users',{
    name:{
        type:String,
    },
    email:{
        type:String,
        unique:true,
    },
    password:{
        type:String,
    },
    cartData:{
        type:Object,
    },
    date:{
        type:Date,
        default:Date.now,
    }
})

//Creating Endpoint for registering the user
app.post('/signup',async(req,res)=>{

    let check = await Users.findOne({email:req.body.email});
    if (check){
        return res.status(400).json({success:false,errors:"existing user found with same email address"})
    }
    let cart = {};
    for (let i =0;i<300;i++){
        cart[i]=0;
    }
    const user = new Users({
        name:req.body.name,
        email:req.body.email,
        password:req.body.password,
        cartData: cart,
    })
    await user.save();
    
    const data = {
        user:{
            id:user.id
        }
    }

    const token = jwt.sign(data, jwtSecret);
    res.json({success:true,token})
})

//creating endpoint for user login
app.post('/login',async (req,res)=>{
    let user = await Users.findOne({email:req.body.email});
    if(user){
        const passCompare = req.body.password === user.password;
        if(passCompare){
            const data = {
                user:{
                    id:user.id,
                }
            }
            const token =jwt.sign(data, jwtSecret);
            console.log("Token generated:", token);
            res.json({success:true,token});
        }
        else{
            res.json({success:false,errors:"Wrong Password"});
        }
    }
    else{
        res.json({success:false, errors:"Wrong Email Id"})
    }
})

//creating endpoint for newcollection data
app.get('/newcollection', async(req, res)=>{
    if (mongoose.connection.readyState !== 1) {
        return res.send([]);
    }
    try {
        let products = await Product.find({}).maxTimeMS(3000);
        let newcollection = products.slice(-8);
        console.log("NewCollection Fetched");
        res.send(newcollection);
    } catch (err) {
        console.warn("NewCollection DB warning:", err.message);
        res.send([]);
    }
})

//creating endpoint for popular in women section
app.get('/popularinwomen',async(req,res)=>{
    if (mongoose.connection.readyState !== 1) {
        return res.send([]);
    }
    try {
        let products = await Product.find({category:"women"}).maxTimeMS(3000);
        let popular_in_women = products.slice(0,4);
        console.log("Popular in women fetched");
        res.send(popular_in_women);
    } catch (err) {
        console.warn("Popular in women DB warning:", err.message);
        res.send([]);
    }
})

//creating middleware to fetch user
const fetchUser = async (req,res,next)=>{
    const token = req.header('auth-token');
    if (!token){
        res.status(401).send({errors:"please autheticate using valid token"})
    }else{
        try{
            const data = jwt.verify(token, jwtSecret);
            req.user=data.user;
            next();
        }catch (error){
            res.status(401).send({errors:"please authenticate using a valid token"});
        }
    }
}


// Creating endpoint for adding products in cart data
app.post('/addtocart',fetchUser, async(req,res)=>{
    console.log("Added",req.body.itemId);
    let userData =  await Users.findOne({_id:req.user.id});
    userData.cartData[req.body.itemId] += 1;
    await Users.findOneAndUpdate({_id:req.user.id},{cartData:userData.cartData})
    res.send("Added")
}) 

// creating endpoint to remove produdcy from cart data
app.post('/removefromcart',fetchUser,async (req,res)=>{
    console.log("Removed",req.body.itemId);
    let userData =  await Users.findOne({_id:req.user.id});
    if(userData.cartData[req.body.itemId]>0)
    userData.cartData[req.body.itemId] -= 1;
    await Users.findOneAndUpdate({_id:req.user.id},{cartData:userData.cartData})
    res.send("Removed")
})

// Helper to safely fetch available DB products without crashing if DB is offline
async function fetchActiveDbProducts() {
    try {
        if (mongoose.connection.readyState === 1) {
            return await Product.find({ available: { $ne: false } }).maxTimeMS(3000).lean();
        }
    } catch (dbErr) {
        console.warn("AI Assistant DB fetch warning:", dbErr.message);
    }
    return [];
}

const visualUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file && /^image\/(jpeg|jpg|png|webp|gif|avif)$/i.test(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Please upload a valid image file (JPG, PNG, WEBP, or GIF)."));
        }
    },
});

// AI Fashion Shopping Assistant endpoint
app.post('/api/ai-assistant', async (req, res) => {
    try {
        const { message, history = [], clientProducts = [], selectedCategory = null } = req.body || {};

        if (!message || typeof message !== 'string' || !message.trim()) {
            return res.status(400).json({
                success: false,
                error: "Please enter a fashion question or outfit request.",
            });
        }

        const dbProducts = await fetchActiveDbProducts();
        const scopedMessage =
            selectedCategory && !/\b(women|woman|men|man|kid|kids)\b/i.test(message)
                ? `${message.trim()} for ${selectedCategory}`
                : message.trim();

        const result = await generateFashionResponse({
            message: scopedMessage,
            history: Array.isArray(history) ? history : [],
            dbProducts,
            clientProducts: Array.isArray(clientProducts) ? clientProducts : [],
        });

        res.json({
            success: true,
            reply: result.reply,
            recommendations: result.recommendations,
            mode: result.mode,
            filters: result.filters || null,
        });
    } catch (err) {
        console.error("AI Assistant error:", err);
        res.status(500).json({
            success: false,
            error: "Unable to process your styling request right now.",
        });
    }
});

// Multimodal "Shop the Look" visual search endpoint
app.post('/api/ai-assistant/visual-search', (req, res) => {
    visualUpload.single('image')(req, res, async (uploadErr) => {
        if (uploadErr) {
            return res.status(400).json({
                success: false,
                error: uploadErr.message || "Invalid image upload.",
            });
        }

        try {
            if (!req.file || !req.file.buffer) {
                return res.status(400).json({
                    success: false,
                    error: "Please attach an outfit photo to search.",
                });
            }

            let clientProducts = [];
            if (req.body && typeof req.body.clientProducts === "string") {
                try {
                    const parsed = JSON.parse(req.body.clientProducts);
                    if (Array.isArray(parsed)) clientProducts = parsed;
                } catch (_) {
                    clientProducts = [];
                }
            }

            let visualFeatures = null;
            if (req.body && typeof req.body.visualFeatures === "string") {
                try {
                    visualFeatures = JSON.parse(req.body.visualFeatures);
                } catch (_) {
                    visualFeatures = null;
                }
            }

            const dbProducts = await fetchActiveDbProducts();
            const result = await generateVisualSearchResponse({
                imageBuffer: req.file.buffer,
                mimeType: req.file.mimetype,
                note: req.body?.note || "",
                selectedCategory: req.body?.selectedCategory || null,
                visualFeatures,
                dbProducts,
                clientProducts,
            });

            res.json({
                success: true,
                reply: result.reply,
                recommendations: result.recommendations,
                detectedAttributes: result.detectedAttributes || null,
                mode: result.mode,
            });
        } catch (err) {
            console.error("Visual Search error:", err);
            res.status(500).json({
                success: false,
                error: "Unable to analyze the uploaded photo right now.",
            });
        }
    });
});

// Serve React SPA routes when frontend/build exists (single-service deployment)
if (fs.existsSync(frontendBuildDir)) {
    app.use((req, res, next) => {
        if (
            req.method !== "GET" ||
            req.path.startsWith("/api/") ||
            req.path.startsWith("/images/")
        ) {
            return next();
        }
        res.sendFile(path.join(frontendBuildDir, "index.html"));
    });
}

app.listen(port,(error)=>{
    if(!error){
        console.log("server running on port " +port)
    }
    else{
        console.log("Error : "+error)
    }
})