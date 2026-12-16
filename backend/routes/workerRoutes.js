const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Worker = require('../models/Worker');
const { protect, workerOnly } = require('../middleware/auth');

router.get('/', async (req, res) => {
  try {
    const users = await User.find({ role: 'worker' }).select('name phone ward');
    const workersWithStatus = await Promise.all(users.map(async (u) => {
      const workerDoc = await Worker.findById(u._id);
      return {
        _id: u._id,
        name: u.name,
        phone: u.phone,
        ward: u.ward,
        status: workerDoc ? workerDoc.status : 'available',
        location: workerDoc?.location || null
      };
    }));
    return res.json({ success: true, workers: workersWithStatus });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.patch('/location', protect, workerOnly, async (req,res)=>{ try { const {lat,lng}=req.body; if(typeof lat!=='number'||typeof lng!=='number') return res.status(400).json({success:false,message:'Valid lat/lng required'}); const w=await Worker.findByIdAndUpdate(req.user._id,{location:{lat,lng}},{new:true}); return res.json({success:true,location:w?.location||null}); } catch(e){return res.status(500).json({success:false,message:e.message});} });


module.exports = router;
