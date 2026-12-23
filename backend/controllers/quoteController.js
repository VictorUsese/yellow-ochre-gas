const QuoteRequest = require("../models/QuoteRequest");

async function createQuote(req, res, next) {
  try {
    const quote = await QuoteRequest.create({
      quoteType: req.body.quoteType,
      customer: req.body.customer,
      postcode: req.body.postcode,
      address: req.body.address,
      details: req.body.details || {},
      emergencyFlag: Boolean(req.body.emergencyFlag),
      consent: Boolean(req.body.consent),
      status: req.body.emergencyFlag ? "Priority quote review" : "New quote request"
    });

    return res.status(201).json({
      publicId: quote.publicId,
      quote,
      notification: {
        email: "queued",
        whatsapp: "queued"
      }
    });
  } catch (error) {
    return next(error);
  }
}

async function getQuote(req, res, next) {
  try {
    const quote = await QuoteRequest.findOne({ publicId: req.params.publicId });
    if (!quote) return res.status(404).json({ message: "Quote request not found" });
    return res.json(quote);
  } catch (error) {
    return next(error);
  }
}

async function listQuotes(req, res, next) {
  try {
    const quotes = await QuoteRequest.find().sort({ emergencyFlag: -1, createdAt: -1 }).limit(100);
    return res.json(quotes);
  } catch (error) {
    return next(error);
  }
}

async function updateQuoteStatus(req, res, next) {
  try {
    const { status, expectedStatus } = req.body || {};
    if (typeof req.params.quoteId !== "string" || !/^[a-f\d]{24}$/i.test(req.params.quoteId)) {
      return res.status(400).json({ message: "Invalid quotation ID" });
    }
    if (!QuoteRequest.allowedStatuses.includes(status) ||
        (expectedStatus !== undefined && typeof expectedStatus !== "string")) {
      return res.status(400).json({ message: "Unsupported or missing quotation status" });
    }
    const quote = await QuoteRequest.findById(req.params.quoteId);
    if (!quote) return res.status(404).json({ message: "Quote request not found" });
    if (expectedStatus !== undefined && quote.status !== expectedStatus) {
      return res.status(409).json({ message: "Quotation status changed. Refresh to review it." });
    }
    if (quote.status === status) return res.json(quote);
    const updated = await QuoteRequest.findOneAndUpdate(
      { _id: quote._id, status: quote.status },
      { $set: { status } },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ message: "Quotation changed. Refresh to review it." });
    return res.json(updated);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createQuote,
  getQuote,
  listQuotes,
  updateQuoteStatus
};
