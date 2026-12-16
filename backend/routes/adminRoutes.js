const express=require('express');
const Report=require('../models/Report');
const User=require('../models/User');
const {protect}=require('../middleware/auth');
const router=express.Router();
router.get('/dashboard',protect,async(req,res)=>{try{if(req.user.role!=='admin')return res.status(403).json({success:false,message:'Admin access required'});const [total,open,urgent,completed,workers,categoryCounts]=await Promise.all([Report.countDocuments(),Report.countDocuments({status:{$nin:['done','completed']}}),Report.countDocuments({priority:'urgent',status:{$nin:['done','completed']}}),Report.countDocuments({status:{$in:['done','completed']}}),User.countDocuments({role:'worker',isActive:true}),Report.aggregate([{$group:{_id:'$category',count:{$sum:1}}},{$sort:{count:-1}}])]);return res.json({success:true,dashboard:{total,open,urgent,completed,workers,categoryCounts}});}catch(e){return res.status(500).json({success:false,message:e.message});}});
module.exports=router;
