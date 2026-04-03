var express = require('express');
var router = express.Router();
let path = require('path')
let { checkLogin } = require('../utils/authHandler')
let { uploadFile } = require('../utils/upload')
let messageModel = require('../schemas/messages')
let userController = require('../controllers/users')

function normalizeUploadPath(filePath) {
    return String(filePath || '').split(path.sep).join('/')
}

router.get('/', checkLogin, async function (req, res, next) {
    try {
        let currentUserId = req.user._id.toString()
        let messages = await messageModel.find({
            $or: [
                { from: req.user._id },
                { to: req.user._id }
            ]
        })
            .sort({ createdAt: -1 })
            .populate({ path: 'from', select: 'username email avatarUrl' })
            .populate({ path: 'to', select: 'username email avatarUrl' })

        let latestMap = new Map()
        for (const message of messages) {
            let fromId = message.from._id.toString()
            let toId = message.to._id.toString()
            let contactId = fromId === currentUserId ? toId : fromId
            if (contactId === currentUserId) {
                continue
            }
            if (!latestMap.has(contactId)) {
                latestMap.set(contactId, message)
            }
        }

        res.send(Array.from(latestMap.values()))
    } catch (error) {
        res.status(400).send({ message: error.message })
    }
})

router.get('/:userID', checkLogin, async function (req, res, next) {
    try {
        let otherUser = await userController.FindById(req.params.userID)
        if (!otherUser) {
            return res.status(404).send({ message: 'userID not found' })
        }

        let messages = await messageModel.find({
            $or: [
                { from: req.user._id, to: req.params.userID },
                { from: req.params.userID, to: req.user._id }
            ]
        })
            .sort({ createdAt: 1 })
            .populate({ path: 'from', select: 'username email avatarUrl' })
            .populate({ path: 'to', select: 'username email avatarUrl' })

        res.send(messages)
    } catch (error) {
        res.status(400).send({ message: error.message })
    }
})

router.post('/', checkLogin, uploadFile.single('file'), async function (req, res, next) {
    try {
        let { to, text } = req.body
        if (!to) {
            return res.status(400).send({ message: 'to khong duoc de trong' })
        }

        let toUser = await userController.FindById(to)
        if (!toUser) {
            return res.status(404).send({ message: 'userID not found' })
        }

        let messageContent
        if (req.file) {
            messageContent = {
                type: 'file',
                text: normalizeUploadPath(req.file.path)
            }
        } else {
            if (!text || !String(text).trim()) {
                return res.status(400).send({ message: 'text khong duoc de trong' })
            }
            messageContent = {
                type: 'text',
                text: String(text).trim()
            }
        }

        let newMessage = new messageModel({
            from: req.user._id,
            to: toUser._id,
            messageContent: messageContent
        })

        await newMessage.save()
        await newMessage.populate({ path: 'from', select: 'username email avatarUrl' })
        await newMessage.populate({ path: 'to', select: 'username email avatarUrl' })

        res.send(newMessage)
    } catch (error) {
        res.status(400).send({ message: error.message })
    }
})

module.exports = router;